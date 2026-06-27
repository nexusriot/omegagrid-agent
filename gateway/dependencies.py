from dataclasses import dataclass
import os

from core.agent import AgentService

from llm.ollama_client import OllamaChatClient
from llm.embeddings_client import OllamaEmbeddingsClient
from llm.openai_client import OpenAIChatClient, OpenAIEmbeddingsClient

from memory.history_store import HistoryStore
from memory.vector_store import VectorStore
from tools.registry import ToolRegistry
from tools.vector_add import VectorAddTool
from tools.vector_search import VectorSearchTool
from tools.cache import SkillCache, CachedSkill
from skills.registry import SkillRegistry
from skills.weather import WeatherSkill
from skills.datetime_skill import DateTimeSkill
from skills.http_request import HttpRequestSkill
from skills.shell_command import ShellCommandSkill
from skills.web_scrape import WebScrapeSkill
from skills.dns_lookup import DnsLookupSkill
from skills.cron_schedule import CronScheduleSkill
from skills.ping_check import PingCheckSkill
from skills.markdown_skill import load_markdown_skills
from skills.ssh_command import SshCommandSkill
from skills.port_scan import PortScanSkill
from skills.http_health import HttpHealthSkill
from skills.whois_lookup import WhoisLookupSkill
from skills.base64_skill import Base64Skill
from skills.hash_skill import HashSkill
from skills.schedule_task import ScheduleTaskSkill
from skills.skill_creator import SkillCreatorSkill
from skills.math_eval import MathEvalSkill
from skills.ip_info import IpInfoSkill
from skills.uuid_gen import UuidGenSkill
from skills.password_gen import PasswordGenSkill
from skills.qr_generate import QrGenerateSkill
from skills.cidr_calc import CidrCalcSkill
from skills.doc_ingest import DocumentIngestSkill
from skills.delegate import DelegateSkill
from scheduler.store import SchedulerStore
from scheduler.runner import SchedulerRunner


@dataclass
class Container:
    agent: AgentService
    history: HistoryStore
    vector: VectorStore
    tools: ToolRegistry
    skills: SkillRegistry
    chat: object  # OllamaChatClient or OpenAIChatClient
    embed: object  # OllamaEmbeddingsClient or OpenAIEmbeddingsClient
    scheduler_store: SchedulerStore = None
    scheduler_runner: SchedulerRunner = None


def _build_openai_clients(default_chat_model: str):

    api_key = os.environ.get("OPENAI_API_KEY", "")
    if not api_key:
        raise ValueError("OPENAI_API_KEY is required when using an OpenAI-compatible provider")

    base_url = os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1")
    chat_model = os.environ.get("OPENAI_CHAT_MODEL", default_chat_model)
    embed_model = os.environ.get("OPENAI_EMBED_MODEL", "text-embedding-3-small")
    timeout = float(os.environ.get("OPENAI_TIMEOUT", "120"))

    api_mode = os.environ.get("OPENAI_API_MODE", "").strip().lower()
    if not api_mode:
        api_mode = "responses" if "codex" in chat_model.lower() else "chat_completions"

    reasoning_effort = os.environ.get("OPENAI_REASONING_EFFORT", "").strip().lower() or None

    chat = OpenAIChatClient(
        api_key=api_key,
        model=chat_model,
        base_url=base_url,
        timeout=timeout,
        api_mode=api_mode,
        reasoning_effort=reasoning_effort,
    )
    embed = OpenAIEmbeddingsClient(api_key=api_key, model=embed_model, base_url=base_url, timeout=timeout)
    return chat, embed


def _build_llm_clients(provider: str):
    """Build chat + embeddings clients based on LLM_PROVIDER env var."""
    if provider == "openai":
        return _build_openai_clients(default_chat_model="gpt-4o-mini")

    if provider in ("openai-codex", "codex"):
        return _build_openai_clients(default_chat_model="gpt-5.3-codex")

    # Default: ollama
    ollama_url = os.environ.get("OLLAMA_URL", "http://127.0.0.1:11434")
    ollama_model = os.environ.get("OLLAMA_MODEL", "llama3:latest")
    ollama_timeout = float(os.environ.get("OLLAMA_TIMEOUT", "120"))
    ollama_embed_model = os.environ.get("OLLAMA_EMBED_MODEL", "nomic-embed-text")
    chat = OllamaChatClient(ollama_url, ollama_model, timeout=ollama_timeout)
    embed = OllamaEmbeddingsClient(ollama_url, ollama_embed_model, timeout=ollama_timeout)
    return chat, embed


def build_container() -> Container:
    data_dir = os.environ.get("DATA_DIR", "/app/data")
    sqlite_path = os.environ.get("AGENT_DB", os.path.join(data_dir, "agent_memory.sqlite3"))
    vector_dir = os.environ.get("AGENT_VECTOR_DIR", os.path.join(data_dir, "vector_db"))
    vector_collection = os.environ.get("AGENT_VECTOR_COLLECTION", "memories")
    context_tail = int(os.environ.get("AGENT_CONTEXT_TAIL", "30"))
    memory_hits = int(os.environ.get("AGENT_MEMORY_HITS", "5"))
    dedup_distance = float(os.environ.get("AGENT_DEDUP_DISTANCE", "0.08"))
    cache_ttl = int(os.environ.get("SKILL_CACHE_TTL", "300"))  # 5-min default

    provider = os.environ.get("LLM_PROVIDER", "ollama").lower()
    chat, embed = _build_llm_clients(provider)

    history = HistoryStore(sqlite_path)
    vector = VectorStore(
        persist_dir=vector_dir,
        collection_name=vector_collection,
        embeddings_client=embed,
        dedup_distance=dedup_distance,
    )

    tools = ToolRegistry()
    tools.register(VectorAddTool(vector_store=vector))
    tools.register(VectorSearchTool(vector_store=vector))

    skill_cache = SkillCache(ttl_seconds=cache_ttl)

    # Skills
    skills = SkillRegistry()
    skills.register(WeatherSkill())
    skills.register(DateTimeSkill())
    skills.register(HttpRequestSkill(
        timeout=float(os.environ.get("SKILL_HTTP_TIMEOUT", "30")),
    ))
    shell_enabled = os.environ.get("SKILL_SHELL_ENABLED", "false").lower() in ("true", "1", "yes")
    skills.register(ShellCommandSkill(enabled=shell_enabled))
    skills.register(WebScrapeSkill(
        timeout=float(os.environ.get("SKILL_HTTP_TIMEOUT", "15")),
    ))
    skills.register(CachedSkill(DnsLookupSkill(), skill_cache))
    skills.register(CronScheduleSkill())
    skills.register(CachedSkill(PingCheckSkill(), skill_cache))
    ssh_enabled = os.environ.get("SKILL_SSH_ENABLED", "false").lower() in ("true", "1", "yes")
    skills.register(PortScanSkill())
    skills.register(CachedSkill(HttpHealthSkill(), skill_cache))
    skills.register(CachedSkill(WhoisLookupSkill(), skill_cache))
    skills.register(Base64Skill())
    skills.register(HashSkill())
    skills.register(MathEvalSkill())
    skills.register(CachedSkill(IpInfoSkill(
        timeout=float(os.environ.get("SKILL_HTTP_TIMEOUT", "10")),
    ), skill_cache))
    skills.register(UuidGenSkill())
    skills.register(PasswordGenSkill())
    skills.register(QrGenerateSkill())
    skills.register(CidrCalcSkill())
    skills.register(SshCommandSkill(
        enabled=ssh_enabled,
        default_identity_file=os.environ.get("SKILL_SSH_IDENTITY_FILE", ""),
        default_user=os.environ.get("SKILL_SSH_DEFAULT_USER", ""),
        private_key_content=os.environ.get("SKILL_SSH_PRIVATE_KEY", ""),
    ))
    skills.register(DocumentIngestSkill(vector_store=vector))

    # Delegate skill — registered now but wired to agent after agent is created
    delegate_skill = DelegateSkill()
    skills.register(delegate_skill)

    # Late-binding callable used by pipeline steps and the scheduler so they
    # always look up the *current* skill registry (which may have been mutated
    # at runtime by skill_creator).
    def skill_executor(skill_name: str, args: dict):
        s = skills.get(skill_name)
        if not s:
            return {"error": f"Skill '{skill_name}' not found"}
        return s.execute(**(args or {}))

    # Load markdown-defined skills from skills/ directory.  Pass the executor
    # so pipeline steps can call other registered skills.
    skills_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "skills")
    for md_skill in load_markdown_skills(skills_dir, skill_executor=skill_executor):
        skills.register(md_skill)

    # Skill creator — lets the agent build new skills at runtime
    skills.register(SkillCreatorSkill(
        skills_dir=skills_dir,
        skill_registry=skills,
        skill_executor=skill_executor,
    ))

    # Scheduler
    scheduler_db = os.path.join(data_dir, "scheduler.sqlite3")
    scheduler_store = SchedulerStore(scheduler_db)
    skills.register(ScheduleTaskSkill(scheduler_store))

    bot_token = os.environ.get("TELEGRAM_BOT_TOKEN", "")
    scheduler_runner = SchedulerRunner(
        store=scheduler_store,
        skill_executor=skill_executor,
        bot_token=bot_token,
        check_interval=60,
    )

    agent = AgentService(
        history_store=history,
        vector_store=vector,
        chat_client=chat,
        tool_registry=tools,
        skill_registry=skills,
        context_tail=context_tail,
        memory_hits=memory_hits,
    )

    # Wire delegate skill to the now-created agent
    delegate_skill.set_agent(agent)

    return Container(agent=agent, history=history, vector=vector,
                     tools=tools, skills=skills, chat=chat, embed=embed,
                     scheduler_store=scheduler_store, scheduler_runner=scheduler_runner)
