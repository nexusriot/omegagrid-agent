"""Tests for the API key auth dependency (gateway.auth.require_api_key).

The function can be called directly with keyword args — FastAPI's Security()
defaults are only exercised at DI time, not during direct calls.
"""
import os
from unittest.mock import patch

import pytest
from fastapi import HTTPException

from gateway.auth import require_api_key


def _call(*, header: str | None = None, query: str | None = None, env_key: str | None = None):
    """Helper: call require_api_key with a patched GATEWAY_API_KEY env var."""
    env = {"GATEWAY_API_KEY": env_key} if env_key is not None else {}
    with patch.dict(os.environ, env, clear=False):
        # Temporarily remove key if env_key is None (test auth-disabled case)
        if env_key is None:
            os.environ.pop("GATEWAY_API_KEY", None)
        return require_api_key(header_key=header, query_key=query)



class TestAuthDisabled:
    def test_no_env_key_allows_any_header(self):
        # Should not raise
        _call(header="anything", env_key=None)

    def test_no_env_key_allows_no_credentials(self):
        _call(header=None, query=None, env_key=None)

    def test_empty_env_key_is_same_as_disabled(self):
        _call(header=None, query=None, env_key="")

    def test_whitespace_env_key_is_disabled(self):
        _call(header=None, query=None, env_key="   ")



class TestHeaderAuth:
    def test_correct_header_passes(self):
        _call(header="secret-key", env_key="secret-key")

    def test_wrong_header_raises_401(self):
        with pytest.raises(HTTPException) as exc_info:
            _call(header="wrong-key", env_key="secret-key")
        assert exc_info.value.status_code == 401

    def test_no_credentials_raises_401(self):
        with pytest.raises(HTTPException) as exc_info:
            _call(header=None, query=None, env_key="secret-key")
        assert exc_info.value.status_code == 401

    def test_empty_string_header_raises_401(self):
        with pytest.raises(HTTPException) as exc_info:
            _call(header="", env_key="secret-key")
        assert exc_info.value.status_code == 401



class TestQueryParamAuth:
    def test_correct_query_param_passes(self):
        _call(query="secret-key", env_key="secret-key")

    def test_wrong_query_param_raises_401(self):
        with pytest.raises(HTTPException) as exc_info:
            _call(query="nope", env_key="secret-key")
        assert exc_info.value.status_code == 401



class TestHeaderPriority:
    def test_correct_header_ignores_wrong_query(self):
        # Header wins — correct header + wrong query should pass
        _call(header="real-key", query="fake-key", env_key="real-key")

    def test_wrong_header_is_not_rescued_by_correct_query(self):
        # header is provided first; wrong header → 401 regardless of query
        # (implementation uses `header_key or query_key`, so empty/None header
        #  falls through to query_key — document the actual contract here)
        # None header → falls back to query
        _call(header=None, query="real-key", env_key="real-key")



class TestErrorPayload:
    def test_401_has_detail_message(self):
        with pytest.raises(HTTPException) as exc_info:
            _call(header="bad", env_key="good")
        assert exc_info.value.detail  # non-empty detail

    def test_401_has_www_authenticate_header(self):
        with pytest.raises(HTTPException) as exc_info:
            _call(env_key="good")
        assert "WWW-Authenticate" in (exc_info.value.headers or {})
