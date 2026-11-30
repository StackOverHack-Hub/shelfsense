"""Signed session snapshots for hosts that do not share process memory.

Tokens contain shopper input and catalogue IDs, not credentials. The private signing
key stays on the server. Native deployments continue to use app.Registry.
"""
import base64
import hmac
import json
import os
import time

import app


def _key():
    key = os.environ.get("SHELFSENSE_SESSION_SECRET", "").encode()
    if len(key) < 32:
        raise app.ApiError(503, "session signing is not configured")
    return key


def _b64(data):
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


def seal(session):
    session.touched = time.time()
    payload = {
        "v": 1, "id": session.id, "shop": session.shop.name, "mode": session.mode,
        "words": session.words, "started": session.started, "touched": session.touched,
        "committed": session.committed, "revisions": session.revisions,
        "truncated": session.truncated, "searches": session.tools.searches,
        "cache": [[list(filters), k, [row[session.shop.profile.id] for row in rows]]
                  for (filters, k), rows in session.tools.cache.items()],
    }
    data = _b64(json.dumps(payload, separators=(",", ":")).encode())
    if len(data) > 52_000:
        raise app.ApiError(413, "session is too large; start a new session")
    return data + "." + _b64(hmac.digest(_key(), data.encode(), "sha256"))


def restore(token, sid):
    if not isinstance(token, str) or not token.isascii() or len(token) > 53_000:
        raise app.ApiError(400, "missing or invalid session_token")
    data, sep, signature = token.partition(".")
    expected = _b64(hmac.digest(_key(), data.encode(), "sha256"))
    if not sep or not hmac.compare_digest(signature.encode(), expected.encode()):
        raise app.ApiError(400, "invalid session_token")
    try:
        payload = json.loads(base64.urlsafe_b64decode(data + "=" * (-len(data) % 4)))
        if payload["v"] != 1 or payload["id"] != sid:
            raise ValueError("session mismatch")
        if time.time() - payload["touched"] > app.SESSION_TTL:
            raise app.ApiError(404, "session expired; start a new session")
        words = payload["words"]
        if not isinstance(words, list) or len(words) > app.MAX_WORDS or not all(isinstance(w, str) for w in words):
            raise ValueError("invalid words")
        shop = app.SHOPS[payload["shop"]]
        if payload["mode"] not in app.MODES:
            raise ValueError("invalid mode")
        rz = app.REZOLVE if shop.profile.path.resolve() == app.KIT_CATALOGUE.resolve() else None
        session = app.Session(shop, payload["mode"], rz)
        session.id = sid
        session.started = payload["started"]
        session._new_agent()
        for filters, k, ids in payload["cache"]:
            cache_key = (tuple(tuple(item) for item in filters), k)
            session.tools.cache[cache_key] = [shop.by_id[pid] for pid in ids]
        # Rebuild parser and safety-gate state using the saved search results.
        # Replay does not count words or searches as new work in service metrics.
        for word in words:
            session.agent.observe(word)
        session.words = words
        session.tools.searches = payload["searches"]
        session.committed = tuple(payload["committed"]) if payload["committed"] else None
        session.revisions = payload["revisions"]
        session.truncated = payload["truncated"]
        return session
    except (KeyError, ValueError, TypeError, UnicodeError) as exc:
        raise app.ApiError(400, "invalid or outdated session_token; start a new session") from exc


class StatelessHandler(app.Handler):
    def _dispatch(self, method):
        self._request_body = None
        self._active = None
        return super()._dispatch(method)

    def _body(self):
        if self._request_body is None:
            self._request_body = super()._body()
        return self._request_body

    def _session(self, sid):
        token = self.headers.get("X-Session-Token") or self._body().get("session_token")
        self._active = restore(token, sid)
        return self._active

    def _route(self, method, parts, query):
        if method == "POST" and parts == ["v1", "sessions"]:
            body = self._body()
            name = body.get("shop") or next(iter(app.SHOPS))
            if not isinstance(name, str):
                raise app.ApiError(400, '"shop" must be a string')
            shop = app.SHOPS.get(name) or self._no_shop(name)
            mode = body.get("mode", "auto")
            if mode not in app.MODES:
                raise app.ApiError(400, f"mode must be one of {app.MODES}")
            rz = app.REZOLVE if shop.profile.path.resolve() == app.KIT_CATALOGUE.resolve() else None
            self._active = app.Session(shop, mode, rz)
            app.METRICS.inc("sessions")
            out = self._active.state()
        else:
            out = super()._route(method, parts, query)
        if self._active is not None and isinstance(out, dict) and method != "DELETE" and parts[-1] != "finish":
            out["session_token"] = seal(self._active)
        if method == "GET" and parts == ["health"]:
            out["session_storage"] = "signed-client-snapshot"
        if method == "GET" and parts == ["metrics"] and isinstance(out, dict):
            out["scope"] = "function-instance"
            out["active_sessions"] = None  # no central registry on this host
        return out
