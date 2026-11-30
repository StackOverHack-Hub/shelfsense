import assert from "node:assert/strict";
import test from "node:test";
import { api } from "../lib/api.ts";

test("the client returns each new session snapshot and forgets finished sessions", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  const responses = [
    { session: "cold", session_token: "first" },
    { state: { session: "cold" }, session_token: "second" },
    { session: "cold", final: null },
    { deleted: "cold" },
  ];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, ...options, body: options.body && JSON.parse(options.body) });
    return new Response(JSON.stringify(responses.shift()), { status: 200 });
  };
  try {
    await api.start("fashion", "auto");
    await api.words("cold", ["navy"]);
    await api.finish("cold");
    await api.drop("cold");
    assert.deepEqual(calls[1].body, { words: ["navy"], session_token: "first" });
    assert.deepEqual(calls[2].body, { session_token: "second" });
    assert.equal(calls[3].body, undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("native servers keep their existing request format", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (_url, options) => {
    calls.push(options);
    return new Response(JSON.stringify({ session: "native" }), { status: 200 });
  };
  try {
    await api.start("fashion", "auto");
    await api.words("native", ["blue"]);
    await api.finish("native");
    assert.deepEqual(JSON.parse(calls[1].body), { words: ["blue"] });
    assert.equal(calls[2].body, undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
