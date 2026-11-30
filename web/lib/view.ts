/**
 * View state reducer for the ShelfSense UI.
 *
 * Every API response (`update`, `finish`) and UI feedback message (`hint`, `reset`)
 * flows through `reduce()` so the visual components always render a consistent
 * snapshot of the backend session without duplicating or fabricating data.
 */
import type { FinishResult, Filters, Product, Step, Update } from "./api";

export interface CandidateSnapshot {
  n: number;
  word: string;
  candidates: number;
}

export interface View {
  steps: Step[];
  commitAt: number | null; // 1-based word number where the agent committed
  card: Product | null; // active product card (committed or final)
  committedCard: Product | null; // early-committed product, preserved if final differs
  when: string; // human-readable earliness summary
  final: string; // post-finish confirmation summary
  finalWarn: boolean; // true when a late word changed the committed answer
  guess: boolean; // final answer with no filter recognised: a best guess, not a match
  searches: number;
  candidates: number | null;
  leading: string | null; // latest leading product ID supplied by the API
  confidence: number; // latest confidence score (0..1) supplied by the API
  revisions: number; // transcript revision count from SessionState
  revised: boolean; // whether the most recent update revised earlier words
  finished: boolean; // true once POST /finish completes
  earlyShare: number;
  changedAfterCommit: boolean;
  rezolve: { reason: string; answer: string | null }[];
  prevFilters: Filters; // filters immediately before the latest update
  filterHistory: Record<string, (string | number)[]>; // tracks distinct values seen per filter key
  leadingHistory: string[]; // distinct leading product IDs seen during the session
  candidateHistory: CandidateSnapshot[]; // narrowing trajectory when candidate counts change
  ms: number[]; // per-word agent latency in milliseconds
  pending: string | null; // latest interim speech word not yet settled
  hint: string;
  hintError: boolean;
}

export const emptyView: View = {
  steps: [],
  commitAt: null,
  card: null,
  committedCard: null,
  when: "",
  final: "",
  finalWarn: false,
  guess: false,
  searches: 0,
  candidates: null,
  leading: null,
  confidence: 0,
  revisions: 0,
  revised: false,
  finished: false,
  earlyShare: 0,
  changedAfterCommit: false,
  rezolve: [],
  prevFilters: {},
  filterHistory: {},
  leadingHistory: [],
  candidateHistory: [],
  ms: [],
  pending: null,
  hint: "",
  hintError: false,
};

export type Action =
  | { type: "reset" }
  | { type: "update"; out: Update; pending?: string | null }
  | { type: "finish"; out: FinishResult }
  | { type: "hint"; text: string; error?: boolean };

/**
 * Computes filter value history, distinct leading candidate IDs, and candidate count
 * checkpoints directly from the ordered list of API `Step` objects.
 */
function summarizeSteps(steps: Step[]) {
  const filterHistory: Record<string, (string | number)[]> = {};
  const leadingHistory: string[] = [];
  const candidateHistory: CandidateSnapshot[] = [];

  for (const st of steps) {
    for (const [k, val] of Object.entries(st.filters)) {
      const list = filterHistory[k] ?? (filterHistory[k] = []);
      if (list.at(-1) !== val) list.push(val);
    }
    if (st.leading && !leadingHistory.includes(st.leading)) {
      leadingHistory.push(st.leading);
    }
    if (st.candidates !== null && st.candidates !== undefined) {
      const prev = candidateHistory.at(-1);
      if (!prev || prev.candidates !== st.candidates) {
        candidateHistory.push({ n: st.n, word: st.word, candidates: st.candidates });
      }
    }
  }

  return { filterHistory, leadingHistory, candidateHistory };
}

export function reduce(v: View, a: Action): View {
  switch (a.type) {
    case "reset":
      return { ...emptyView, hint: v.hint, hintError: v.hintError };

    case "hint":
      return { ...v, hint: a.text, hintError: !!a.error };

    case "update": {
      const prevFilters = v.steps.at(-1)?.filters ?? {};
      let steps = a.out.revised ? [] : v.steps;
      let { commitAt, card, committedCard, candidates } = v;
      if (a.out.revised) commitAt = null;
      steps = [...steps];
      const ms = [...v.ms];

      for (const st of a.out.steps) {
        steps.push(st);
        ms.push(st.ms);
        if (st.commit) {
          card = st.commit;
          committedCard = st.commit;
          commitAt = st.n;
        }
      }

      const s = a.out.state;
      if (s.committed && commitAt === null) {
        // Preserve an already-committed product if a speech revision occurred
        card = s.committed;
        committedCard = s.committed;
        commitAt = s.committed_at;
      }

      const last = steps.at(-1);
      if (last && last.candidates !== null && last.candidates !== undefined) {
        candidates = last.candidates;
      } else if (commitAt === null) {
        candidates = null;
      }

      const { filterHistory, leadingHistory, candidateHistory } = summarizeSteps(steps);

      return {
        ...v,
        steps,
        ms,
        commitAt,
        card,
        committedCard,
        candidates,
        leading: last?.leading ?? v.leading,
        confidence: last?.confidence ?? (commitAt !== null ? 1 : 0),
        revisions: s.revisions,
        revised: !!a.out.revised,
        finished: false,
        prevFilters,
        filterHistory,
        leadingHistory,
        candidateHistory,
        searches: s.searches,
        pending: a.pending ?? null,
      };
    }

    case "finish": {
      const out = a.out;
      const total = out.words;
      let { card, commitAt, when } = v;
      let final: string;
      let finalWarn = false;
      let guess = false;
      const committedCard = out.committed ?? v.committedCard;

      if (out.committed && out.final && out.committed.id === out.final.id) {
        const early = total - (out.committed_at ?? total);
        when = early > 0 ? `${early} of ${total} words before you finished` : "on your last word";
        final = `Final answer confirmed: same product across ${out.searches} search${out.searches === 1 ? "" : "es"}.`;
      } else if (out.final) {
        // Show the final product as the primary recommendation; keep committedCard for comparison if different
        card = out.final;
        if (!out.committed) {
          commitAt = total;
        }
        guess = !out.committed && Object.keys(v.steps.at(-1)?.filters ?? {}).length === 0;
        when = out.committed ? "updated after late correction" : guess ? "nothing recognised" : "confirmed at end of request";
        final = out.committed
          ? "The final answer differs from the early commit (a late correction changed the match)."
          : guess
            ? "No brand, category, colour, size or budget was recognised, so this is only a best guess."
            : "The agent waited until the final word so no late detail could change the choice.";
        finalWarn = !!out.committed || guess;
      } else {
        card = null;
        commitAt = null;
        when = "no matching product";
        finalWarn = !!out.committed;
        final = "No product in this catalogue matched all requested filters.";
      }

      if (out.rezolve?.length) {
        const r = out.rezolve[0];
        final +=
          ` Rezolve Labs semantic fallback was queried (${r.reason})` +
          (r.answer ? " and supplied the recommendation." : ", but returned no match.");
      }

      return {
        ...v,
        card,
        committedCard,
        commitAt,
        when,
        final,
        finalWarn,
        guess,
        finished: true,
        earlyShare: out.early_share ?? 0,
        changedAfterCommit: !!out.changed_after_commit,
        confidence: out.final ? v.confidence : 0,
        candidates: out.final ? v.candidates : 0,
        leading: out.final ? v.leading : null,
        rezolve: out.rezolve ?? [],
        revisions: out.revisions,
        searches: out.searches,
        pending: null,
      };
    }
  }
}

export const rupees = (n: number | string) => "₹" + Number(n).toLocaleString("en-IN");

export function meanMs(ms: number[]): string {
  return ms.length ? (ms.reduce((a, b) => a + b, 0) / ms.length).toFixed(2) : "–";
}
