from __future__ import annotations

import hashlib
import json
import time
from typing import Any, Dict, Tuple


class SkillCache:
    """Simple in-process TTL cache keyed on (skill_name, kwargs)."""

    def __init__(self, ttl_seconds: int = 300):
        self.ttl = ttl_seconds
        self._store: Dict[str, Tuple[Any, float]] = {}

    def _key(self, skill_name: str, kwargs: dict) -> str:
        raw = json.dumps({"s": skill_name, "a": kwargs}, sort_keys=True, ensure_ascii=False)
        return hashlib.md5(raw.encode()).hexdigest()

    def get(self, skill_name: str, kwargs: dict) -> Tuple[Any, bool]:
        k = self._key(skill_name, kwargs)
        entry = self._store.get(k)
        if entry and entry[1] > time.time():
            return entry[0], True
        return None, False

    def set(self, skill_name: str, kwargs: dict, result: Any) -> None:
        k = self._key(skill_name, kwargs)
        self._store[k] = (result, time.time() + self.ttl)


class CachedSkill:
    """Wraps a skill's execute() with a TTL cache. Cache misses on error results."""

    def __init__(self, skill, cache: SkillCache):
        self._skill = skill
        self._cache = cache
        self.name = skill.name
        self.description = skill.description
        self.parameters = skill.parameters

    def execute(self, **kwargs) -> Dict[str, Any]:
        result, hit = self._cache.get(self.name, kwargs)
        if hit:
            return {**result, "_cached": True}
        result = self._skill.execute(**kwargs)
        if "error" not in result:
            self._cache.set(self.name, kwargs, result)
        return result

    def schema(self) -> Dict[str, Any]:
        return self._skill.schema()
