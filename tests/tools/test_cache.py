"""Tests for SkillCache (TTL logic) and CachedSkill (wrapper behaviour).

These tests use time.time() mocking to control cache expiry without sleeping.
"""
import time
from unittest.mock import MagicMock, patch

import pytest

from tools.cache import CachedSkill, SkillCache


@pytest.fixture
def cache():
    return SkillCache(ttl_seconds=60)


def _make_skill(name: str = "mock_skill", result: dict | None = None, *, raise_on_call=False):
    skill = MagicMock()
    skill.name = name
    skill.description = "A mock skill"
    skill.parameters = {"x": {"type": "string"}}
    if raise_on_call:
        skill.execute.side_effect = RuntimeError("skill exploded")
    else:
        skill.execute.return_value = result if result is not None else {"value": 42}
    skill.schema.return_value = {"name": name, "description": "A mock skill", "parameters": {}}
    return skill


class TestSkillCacheGet:
    def test_miss_on_empty(self, cache):
        result, hit = cache.get("dns_lookup", {"domain": "example.com"})
        assert hit is False
        assert result is None

    def test_hit_after_set(self, cache):
        cache.set("dns_lookup", {"domain": "example.com"}, {"ip": "1.2.3.4"})
        result, hit = cache.get("dns_lookup", {"domain": "example.com"})
        assert hit is True
        assert result == {"ip": "1.2.3.4"}

    def test_miss_after_ttl_expired(self, cache):
        cache.set("dns_lookup", {"domain": "x.com"}, {"ip": "1.1.1.1"})
        with patch("tools.cache.time") as mock_time:
            mock_time.time.return_value = time.time() + 999
            result, hit = cache.get("dns_lookup", {"domain": "x.com"})
        assert hit is False
        assert result is None

    def test_different_args_are_different_keys(self, cache):
        cache.set("dns_lookup", {"domain": "a.com"}, {"ip": "1.1.1.1"})
        _, hit = cache.get("dns_lookup", {"domain": "b.com"})
        assert hit is False

    def test_different_skill_names_are_different_keys(self, cache):
        cache.set("skill_a", {"x": 1}, {"ok": True})
        _, hit = cache.get("skill_b", {"x": 1})
        assert hit is False

    def test_kwargs_order_does_not_affect_key(self, cache):
        """dict key ordering must not change the cache key."""
        cache.set("s", {"a": 1, "b": 2}, {"ok": True})
        _, hit = cache.get("s", {"b": 2, "a": 1})
        assert hit is True

    def test_set_overwrites_existing_entry(self, cache):
        cache.set("s", {"q": "x"}, {"v": 1})
        cache.set("s", {"q": "x"}, {"v": 2})
        result, hit = cache.get("s", {"q": "x"})
        assert hit is True
        assert result == {"v": 2}


class TestCachedSkillDelegation:
    def test_name_and_description_forwarded(self):
        skill = _make_skill(name="my_skill")
        wrapped = CachedSkill(skill, SkillCache())
        assert wrapped.name == "my_skill"
        assert wrapped.description == skill.description
        assert wrapped.parameters is skill.parameters

    def test_schema_forwarded(self):
        skill = _make_skill()
        wrapped = CachedSkill(skill, SkillCache())
        assert wrapped.schema() == skill.schema()


class TestCachedSkillExecution:
    def test_miss_calls_through_and_caches(self):
        skill = _make_skill(result={"data": "fresh"})
        wrapped = CachedSkill(skill, SkillCache(ttl_seconds=60))
        result = wrapped.execute(q="hello")
        assert result == {"data": "fresh"}
        skill.execute.assert_called_once_with(q="hello")

    def test_hit_returns_cached_and_skips_skill(self):
        skill = _make_skill(result={"data": "fresh"})
        wrapped = CachedSkill(skill, SkillCache(ttl_seconds=60))
        wrapped.execute(q="hello")
        result = wrapped.execute(q="hello")
        assert result["_cached"] is True
        assert skill.execute.call_count == 1

    def test_cache_hit_includes_original_result_fields(self):
        skill = _make_skill(result={"ip": "1.2.3.4", "city": "Berlin"})
        wrapped = CachedSkill(skill, SkillCache(ttl_seconds=60))
        wrapped.execute(domain="x.com")
        cached = wrapped.execute(domain="x.com")
        assert cached["ip"] == "1.2.3.4"
        assert cached["city"] == "Berlin"
        assert cached["_cached"] is True

    def test_error_result_not_cached(self):
        skill = _make_skill(result={"error": "timeout"})
        wrapped = CachedSkill(skill, SkillCache(ttl_seconds=60))
        wrapped.execute(host="bad")
        wrapped.execute(host="bad")
        assert skill.execute.call_count == 2

    def test_success_after_error_is_cached(self):
        skill = _make_skill()
        skill.execute.side_effect = [{"error": "nope"}, {"value": 99}]
        wrapped = CachedSkill(skill, SkillCache(ttl_seconds=60))
        wrapped.execute(x=1)
        wrapped.execute(x=1)
        r = wrapped.execute(x=1)
        assert r["_cached"] is True
        assert skill.execute.call_count == 2

    def test_different_kwargs_each_miss(self):
        skill = _make_skill()
        wrapped = CachedSkill(skill, SkillCache(ttl_seconds=60))
        wrapped.execute(domain="a.com")
        wrapped.execute(domain="b.com")
        assert skill.execute.call_count == 2

    def test_expired_entry_calls_through_again(self):
        skill = _make_skill(result={"v": 1})
        wrapped = CachedSkill(skill, SkillCache(ttl_seconds=10))
        wrapped.execute(x=1)
        with patch("tools.cache.time") as mock_time:
            mock_time.time.return_value = time.time() + 999
            wrapped.execute(x=1)
        assert skill.execute.call_count == 2
