import assert from "node:assert/strict";
import test from "node:test";
import { emptyView, reduce } from "../lib/view.ts";

const product = { id: "P0086", title: "Navy sneakers", price: 4449, attributes: { size: "7" } };
const state = {
  session: "test", shop: "fashion", mode: "auto", words: 12, committed: product,
  committed_at: 8, searches: 1, revisions: 0, truncated: false,
};

test("a final no-match clears the previously committed recommendation", () => {
  const before = { ...emptyView, card: product, committedCard: product, commitAt: 8, confidence: 1 };
  const after = reduce(before, { type: "finish", out: {
    ...state, final: null, early_share: 0, changed_after_commit: true, rezolve: [],
  } });
  assert.equal(after.card, null);
  assert.equal(after.commitAt, null);
  assert.equal(after.confidence, 0);
  assert.equal(after.candidates, 0);
  assert.equal(after.committedCard, product);
  assert.equal(after.finalWarn, true);
  assert.match(after.final, /No product/);
});

test("a valid late correction replaces the displayed recommendation", () => {
  const replacement = { ...product, id: "P0087", attributes: { size: "8" } };
  const before = { ...emptyView, card: product, committedCard: product, commitAt: 8 };
  const after = reduce(before, { type: "finish", out: {
    ...state, final: replacement, early_share: 0, changed_after_commit: true, rezolve: [],
  } });
  assert.equal(after.card, replacement);
  assert.equal(after.committedCard, product);
  assert.equal(after.finalWarn, true);
});
