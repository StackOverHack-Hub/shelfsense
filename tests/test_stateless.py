"""Cold-start session continuity and HTTP contract for the Vercel adapter."""
import json
import os
import sys
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
import app
from stateless import StatelessHandler, restore, seal


class Stateless(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.secret = patch.dict(os.environ, {"SHELFSENSE_SESSION_SECRET": "test-only-signing-secret-at-least-32-characters"})
        cls.secret.start()
        cls.server = app.make_server(port=0, keys="", rate=0)
        cls.server.RequestHandlerClass = StatelessHandler
        cls.url = f"http://127.0.0.1:{cls.server.server_port}"
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.secret.stop()

    def call(self, path, body):
        request = urllib.request.Request(self.url + path, data=json.dumps(body).encode(),
                                         headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(request) as response:
                return response.status, json.loads(response.read())
        except urllib.error.HTTPError as error:
            with error:
                return error.code, json.loads(error.read())

    def test_separate_http_requests_need_no_registry(self):
        status, state = self.call("/v1/sessions", {"shop": "fashion"})
        self.assertEqual(status, 200)
        sid, token = state["session"], state["session_token"]
        for word in "navy Loomsy sneakers size 7 under 4500 if you have it".split():
            app.REGISTRY.sessions.clear()  # model a different worker on every request
            status, update = self.call(f"/v1/sessions/{sid}/words", {"words": [word], "session_token": token})
            self.assertEqual(status, 200)
            token = update["session_token"]
        status, final = self.call(f"/v1/sessions/{sid}/finish", {"session_token": token})
        self.assertEqual(status, 200)
        self.assertEqual(final["final"]["id"], "P0086")
        self.assertEqual(final["searches"], 1)
        self.assertIsNotNone(final["committed"])
        self.assertNotIn("session_token", final)

    def test_cold_replay_matches_native_updates_and_budget_correction(self):
        native = app.Session(app.SHOPS["fashion"], "auto", None)
        cold = app.Session(app.SHOPS["fashion"], "auto", None)
        for word in "navy Loomsy sneakers size 7 under 4500 if you have it actually budget 100".split():
            cold = restore(seal(cold), cold.id)
            expected, actual = native.add_words([word])[0], cold.add_words([word])[0]
            expected.pop("ms")
            actual.pop("ms")
            self.assertEqual(actual, expected)
        final = restore(seal(cold), cold.id).finish()
        self.assertIsNone(final["final"])
        self.assertTrue(final["changed_after_commit"])
        self.assertEqual(final["searches"], native.finish()["searches"])

    def test_transcript_revisions_and_cache_survive_restore(self):
        native = app.Session(app.SHOPS["electronics"], "speech", None)
        cold = app.Session(app.SHOPS["electronics"], "speech", None)
        for text, final in [("Nexo green mobile with 256 gigs", False),
                            ("Nexo blue mobile with 256 gigs under 60k please", True)]:
            cold = restore(seal(cold), cold.id)
            native.transcript(text, final)
            cold.transcript(text, final)
        actual = restore(seal(cold), cold.id).finish()
        expected = native.finish()
        for field in ("final", "revisions", "searches", "committed", "committed_at"):
            self.assertEqual(actual[field], expected[field])
        self.assertEqual(actual["final"]["attributes"]["color"], "blue")

    def test_tampering_wrong_session_missing_token_and_expiry(self):
        session = app.Session(app.SHOPS["fashion"], "auto", None)
        token = seal(session)
        for bad_token, sid in [(None, session.id), (token + "x", session.id),
                               ("x" + token, session.id), (token, "another-session"),
                               (token.split(".")[0] + ".é", session.id)]:
            with self.assertRaises(app.ApiError) as error:
                restore(bad_token, sid)
            self.assertEqual(error.exception.status, 400)
        with patch("stateless.time.time", return_value=session.touched + app.SESSION_TTL + 1):
            with self.assertRaises(app.ApiError) as error:
                restore(token, session.id)
        self.assertEqual(error.exception.status, 404)

    def test_missing_signing_secret_fails_closed(self):
        with patch.dict(os.environ, {"SHELFSENSE_SESSION_SECRET": ""}):
            status, result = self.call("/v1/sessions", {"shop": "fashion"})
        self.assertEqual(status, 503)
        self.assertIn("not configured", result["error"])

    def test_snapshot_respects_word_limit(self):
        session = app.Session(app.SHOPS["fashion"], "auto", None)
        session.add_words(["please"] * (app.MAX_WORDS + 1))
        restored = restore(seal(session), session.id)
        self.assertEqual(len(restored.words), app.MAX_WORDS)
        self.assertTrue(restored.truncated)


if __name__ == "__main__":
    unittest.main()
