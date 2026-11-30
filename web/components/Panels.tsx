/**
 * ShelfSense Command Centre Panels (Zone B Context + Zone C Product Discovery)
 *
 * Zone B exports (compact shopping context sidebar):
 * - `ContextWordStream`: Current shopping request words & live pending speech token.
 * - `ContextFilters`: The 5 core extracted dimensions (Category, Colour, Size, Budget, Brand)
 *   plus any shop-specific slot (e.g., `storage`), showing real New / Updated / Confirmed states.
 * - `ContextTimeline`: Compact chronological AI milestones derived from `View.steps`.
 * - `ContextMetrics`: 2x2 session metrics + collapsible technical diagnostics.
 *
 * Zone C export (main discovery workspace):
 * - `ProductDiscovery`: Hybrid leading product card + compact alternative candidate cards.
 */
import type { Filters, Mode, ShopInfo, Step } from "@/lib/api";
import { meanMs, rupees, type View } from "@/lib/view";
import { ProductVisual, ShelfSenseSymbol } from "./BrandMark";
import s from "./demo.module.css";

const cx = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(" ");

function valueWords(steps: Step[]): boolean[] {
  const seen: Filters = {};
  const out: boolean[] = [];
  for (const st of steps) {
    out.push(Object.keys(st.filters).some((k) => seen[k] !== st.filters[k]));
    Object.assign(seen, st.filters);
  }
  return out;
}

/**
 * Zone B (1): Current shopping request transcript card.
 */
export function ContextWordStream({
  steps,
  commitAt,
  pending,
}: {
  steps: Step[];
  commitAt: number | null;
  pending: string | null;
}) {
  const signal = valueWords(steps);

  return (
    <div className={s.contextCard}>
      <div className={s.contextCardHead}>
        <span className={s.contextLabel}>1 · Shopping Request</span>
        <span className={s.contextMeta}>
          {steps.length} word{steps.length === 1 ? "" : "s"}
        </span>
      </div>
      <div className={s.wordList} aria-live="polite">
        {steps.length === 0 && !pending && (
          <span className={s.wordEmpty}>Words appear here live as you type, replay, or speak.</span>
        )}
        {steps.map((st, i) => (
          <span
            key={st.n}
            title={`Word #${st.n} · ${st.ms.toFixed(2)} ms`}
            className={cx(
              s.word,
              signal[i] && s.wordSignal,
              st.n === commitAt && s.wordCommit,
              commitAt !== null && st.n > commitAt && s.wordAfter,
            )}
          >
            {st.word}
          </span>
        ))}
        {pending && <span className={cx(s.word, s.wordPending)}>{pending}…</span>}
      </div>
    </div>
  );
}

interface FilterDimension {
  id: string;
  label: string;
  keys: string[];
}

const CORE_DIMENSIONS: FilterDimension[] = [
  { id: "category", label: "Category", keys: ["category", "type"] },
  { id: "colour", label: "Colour", keys: ["colour", "color"] },
  { id: "size", label: "Size", keys: ["size"] },
  { id: "budget", label: "Budget", keys: ["max_price"] },
  { id: "brand", label: "Brand", keys: ["brand"] },
];

/**
 * Zone B (2): Live Extracted Filters (Category, Colour, Size, Budget, Brand + extras).
 */
export function ContextFilters({
  filters,
  previous,
  filterHistory,
  confirmed,
  hasSteps,
}: {
  filters: Filters | undefined;
  previous: Filters;
  filterHistory: Record<string, (string | number)[]>;
  confirmed: boolean;
  hasSteps: boolean;
}) {
  const active = filters ?? {};
  const mappedKeys = new Set(CORE_DIMENSIONS.flatMap((d) => d.keys));
  const extraKeys = Object.keys(active).filter((k) => !mappedKeys.has(k));
  const dimensions: FilterDimension[] = [
    ...CORE_DIMENSIONS,
    ...extraKeys.map((k) => ({ id: k, label: k, keys: [k] })),
  ];
  const activeCount = Object.keys(active).length;

  return (
    <div className={s.contextCard}>
      <div className={s.contextCardHead}>
        <span className={s.contextLabel}>2 · Extracted Filters</span>
        <span className={s.contextMeta}>{activeCount} active</span>
      </div>

      <div className={s.filterStack}>
        {dimensions.map((dim) => {
          const matchedKey = dim.keys.find((k) => active[k] !== undefined);
          const rawVal = matchedKey ? active[matchedKey] : undefined;
          const displayVal =
            rawVal === undefined
              ? null
              : matchedKey === "max_price"
                ? `Under ${rupees(rawVal)}`
                : String(rawVal);

          const history = matchedKey ? filterHistory[matchedKey] ?? [] : [];
          const prevVal = matchedKey ? previous[matchedKey] : undefined;
          const isUpdated =
            rawVal !== undefined && (history.length > 1 || (prevVal !== undefined && prevVal !== rawVal));
          const isNew = rawVal !== undefined && !isUpdated && !confirmed && prevVal === undefined && hasSteps;
          const status = isUpdated
            ? "Updated"
            : confirmed && rawVal !== undefined
              ? "Confirmed"
              : isNew
                ? "New"
                : rawVal !== undefined
                  ? "Set"
                  : null;

          return (
            <div
              key={dim.id}
              className={cx(
                s.filterRow,
                rawVal !== undefined && s.filterRowActive,
                isNew && s.filterRowNew,
                confirmed && rawVal !== undefined && !isUpdated && s.filterRowConfirmed,
                isUpdated && s.filterRowUpdated,
              )}
            >
              <div className={s.filterRowLeft}>
                <span className={s.filterKey}>{dim.label}</span>
                {displayVal ? (
                  <span className={s.filterVal}>{displayVal}</span>
                ) : (
                  <span className={s.filterEmptyVal}>—</span>
                )}
              </div>
              {status && (
                <span
                  className={cx(
                    s.pillStatus,
                    isNew && s.pillNew,
                    isUpdated && s.pillUpdated,
                    confirmed && !isUpdated && s.pillConfirmed,
                  )}
                >
                  {status}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface TimelineEvent {
  id: string;
  title: string;
  detail: string;
  meta: string;
  state: "completed" | "active" | "pending";
  success?: boolean;
}

function buildTimeline(view: View, busy: boolean, speechListening: boolean): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  if (speechListening && view.steps.length === 0) {
    return [
      {
        id: "listening",
        title: "Listening to microphone",
        detail: "Streaming interim speech transcript",
        meta: "LIVE",
        state: "active",
      },
    ];
  }

  if (view.steps.length === 0) {
    return [
      {
        id: "standby",
        title: "Awaiting request",
        detail: "Ready for text, sample, or voice",
        meta: "IDLE",
        state: "pending",
      },
    ];
  }

  events.push({
    id: "received",
    title: "Request stream received",
    detail: `${view.steps.length} word${view.steps.length === 1 ? "" : "s"} parsed`,
    meta: "#1",
    state: "completed",
  });

  const seen: Filters = {};
  let lastCandidates: number | null = null;
  let lastLeading: string | null = null;

  for (const st of view.steps) {
    for (const [k, val] of Object.entries(st.filters)) {
      if (seen[k] !== val) {
        const verb = seen[k] !== undefined ? "updated" : "detected";
        const formatted = k === "max_price" ? `budget < ${rupees(val)}` : `${k}: ${val}`;
        events.push({
          id: `f-${k}-${st.n}`,
          title: `Filter ${verb}`,
          detail: formatted,
          meta: `#${st.n}`,
          state: "completed",
        });
        seen[k] = val;
      }
    }

    if (st.candidates !== null && st.candidates !== undefined && st.candidates !== lastCandidates) {
      events.push({
        id: `c-${st.n}`,
        title: `Pool updated (${st.candidates})`,
        detail: st.candidates === 1 ? "Single match isolated" : `${st.candidates} products fit`,
        meta: `#${st.n}`,
        state: "completed",
      });
      lastCandidates = st.candidates;
    }

    if (st.leading && st.leading !== lastLeading) {
      events.push({
        id: `l-${st.n}`,
        title: `Leading: ${st.leading}`,
        detail: `${Math.round(st.confidence * 100)}% model confidence`,
        meta: `#${st.n}`,
        state: "completed",
      });
      lastLeading = st.leading;
    }

    if (st.commit) {
      events.push({
        id: `commit-${st.n}`,
        title: "Committed early",
        detail: st.commit.title,
        meta: `#${st.n}`,
        state: "completed",
        success: true,
      });
    }
  }

  if (view.finished) {
    events.push({
      id: "done",
      title: view.card ? "Final recommendation verified" : "Completed with no match",
      detail: `${view.searches} search${view.searches === 1 ? "" : "es"}`,
      meta: "END",
      state: "completed",
      success: !!view.card && !view.finalWarn,
    });
  } else if (busy || speechListening) {
    events.push({
      id: "busy",
      title: speechListening ? "Listening…" : "Evaluating words…",
      detail: "Waiting before locking final choice",
      meta: "LIVE",
      state: "active",
    });
  }

  return events;
}

/**
 * Zone B (3): Compact AI Progress & Activity timeline.
 */
export function ContextTimeline({
  view,
  busy,
  speechListening,
}: {
  view: View;
  busy: boolean;
  speechListening: boolean;
}) {
  const all = buildTimeline(view, busy, speechListening);
  const visible = all.length > 5 ? [all[0], ...all.slice(-4)] : all;

  return (
    <div className={s.contextCard}>
      <div className={s.contextCardHead}>
        <span className={s.contextLabel}>3 · AI Activity</span>
        <span className={s.contextMeta}>{all.length} events</span>
      </div>
      <ol className={s.timeline}>
        {visible.map((ev) => (
          <li
            key={ev.id}
            className={cx(
              s.timelineItem,
              ev.state === "active" && s.timelineItemActive,
              ev.success && s.timelineItemSuccess,
            )}
          >
            <span
              aria-hidden="true"
              className={cx(
                s.nodeMarker,
                ev.state === "completed" && s.nodeCompleted,
                ev.state === "active" && s.nodeActive,
              )}
            >
              {ev.state === "completed" ? (
                <svg width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.4">
                  <path d="M2.5 6.2 5 8.7 9.5 3.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                <svg width="6" height="6" viewBox="0 0 6 6" fill="currentColor">
                  <circle cx="3" cy="3" r="2.2" />
                </svg>
              )}
            </span>
            <div>
              <div className={s.timelineTitle}>{ev.title}</div>
              <div className={s.timelineDetail}>{ev.detail}</div>
            </div>
            <span className={s.timelineMeta}>{ev.meta}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * Zone B (4 & 5): Compact Session Metrics & Collapsible Diagnostics.
 */
export function ContextMetrics({
  view,
  mode,
  shopName,
  busy,
}: {
  view: View;
  mode: Mode;
  shopName: string;
  busy: boolean;
}) {
  const conf = view.steps.length
    ? `${Math.round((view.commitAt !== null && view.confidence === 0 ? 1 : view.confidence) * 100)}%`
    : "–";
  const commit =
    view.commitAt !== null
      ? `#${view.commitAt}`
      : view.finished
        ? view.card
          ? "End"
          : "None"
        : busy
          ? "…"
          : "Idle";

  return (
    <div className={s.contextCard}>
      <div className={s.contextCardHead}>
        <span className={s.contextLabel}>4 · Session Telemetry</span>
        <span className={s.contextMeta}>{view.searches} searches</span>
      </div>

      <div className={s.miniMetrics}>
        <div className={s.miniMetric}>
          <div className={s.miniVal}>{view.candidates ?? "–"}</div>
          <div className={s.miniKey}>Candidates</div>
        </div>
        <div className={s.miniMetric}>
          <div className={cx(s.miniVal, view.commitAt !== null && s.miniValBrand)}>{conf}</div>
          <div className={s.miniKey}>Confidence</div>
        </div>
        <div className={s.miniMetric}>
          <div className={s.miniVal}>{view.ms.length ? `${meanMs(view.ms)} ms` : "–"}</div>
          <div className={s.miniKey}>Avg / word</div>
        </div>
        <div className={s.miniMetric}>
          <div className={cx(s.miniVal, view.commitAt !== null && s.miniValBrand)}>{commit}</div>
          <div className={s.miniKey}>Commit</div>
        </div>
      </div>

      <details className={s.diagnostics}>
        <summary className={s.diagnosticsSummary}>
          <span>Diagnostics</span>
          <span>{mode}</span>
        </summary>
        <div className={s.diagnosticsBody}>
          <div className={s.diagRow}>
            <span>Shop</span>
            <span>{shopName || "–"}</span>
          </div>
          <div className={s.diagRow}>
            <span>Revisions</span>
            <span>{view.revisions}</span>
          </div>
          <div className={s.diagRow}>
            <span>Early share</span>
            <span>{view.finished ? `${Math.round(view.earlyShare * 100)}%` : "–"}</span>
          </div>
          {view.rezolve.length > 0 && (
            <div className={s.diagRow}>
              <span>Rezolve fallback</span>
              <span>{view.rezolve[0].answer ?? "none"}</span>
            </div>
          )}
        </div>
      </details>
    </div>
  );
}

/**
 * Zone C: Hybrid Product Discovery Card (Leading candidate + compact alternatives).
 */
export function ProductDiscovery({
  view,
  activeShop,
  busy,
}: {
  view: View;
  activeShop: ShopInfo | undefined;
  busy: boolean;
}) {
  const {
    card,
    committedCard,
    commitAt,
    when,
    final,
    finalWarn,
    leading,
    candidates,
    finished,
    changedAfterCommit,
  } = view;
  const lastFilters = view.steps.at(-1)?.filters ?? {};
  const priorLeadings = view.leadingHistory.filter((id) => id !== (card?.id ?? leading));
  const showSuperseded = changedAfterCommit && committedCard && card && committedCard.id !== card.id;

  if (card) {
    const brand = card.attributes.brand;
    return (
      <section className={cx(s.leadingCard, s.leadingCardActive)} aria-label="Leading product recommendation">
        <div className={s.cardHeaderRow}>
          <span className={view.guess ? s.badgeGuess : s.badgeCommit}>
            {view.guess
              ? "Best guess"
              : commitAt !== null && !finished
              ? `Committed · Word ${commitAt}`
              : finished && !changedAfterCommit
                ? `Confirmed · Word ${commitAt}`
                : "Final Recommendation"}
          </span>
          {when && <span className={s.timingTag}>{when}</span>}
        </div>

        <ProductVisual product={card} shop={activeShop?.name ?? ""} />

        <h2 className={s.productTitle}>{card.title}</h2>

        <div className={s.priceRow}>
          <span className={s.productPrice}>{rupees(card.price)}</span>
          {brand && <span className={s.productBrand}>{brand}</span>}
        </div>

        <div className={s.attrGrid}>
          {Object.entries(card.attributes).map(([k, v]) => (
            <div key={k} className={s.attrBox}>
              <span className={s.attrKey}>{k}</span>
              <span className={s.attrVal}>{v}</span>
            </div>
          ))}
        </div>

        {final && <div className={cx(s.finalBanner, finalWarn && s.finalBannerWarn)}>{final}</div>}

        {(showSuperseded || priorLeadings.length > 0 || view.candidateHistory.length > 1) && (
          <div className={s.altBlock}>
            <div className={s.contextCardHead} style={{ marginBottom: 0 }}>
              <span className={s.contextLabel}>Alternative &amp; prior candidates</span>
              <span className={s.contextMeta}>{candidates ?? 1} in final pool</span>
            </div>
            <div className={s.altGrid}>
              {showSuperseded && committedCard && (
                <div className={s.altCard}>
                  <span className={s.attrKey}>Earlier commit</span>
                  <span className={s.altTitle}>{committedCard.title}</span>
                  <span className={s.altMeta}>
                    {committedCard.id} · {rupees(committedCard.price)}
                  </span>
                </div>
              )}
              {priorLeadings.map((pid) => (
                <div key={pid} className={s.altCard}>
                  <span className={s.attrKey}>Earlier leading ID</span>
                  <span className={s.altTitle}>Item {pid}</span>
                  <span className={s.altMeta}>Replaced as filters narrowed</span>
                </div>
              ))}
              {view.candidateHistory.length > 1 && (
                <div className={s.altCard}>
                  <span className={s.attrKey}>Candidate funnel</span>
                  <span className={s.altTitle}>{view.candidateHistory.map((c) => c.candidates).join(" → ")}</span>
                  <span className={s.altMeta}>Across {view.steps.length} words</span>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    );
  }

  if (view.steps.length > 0) {
    const activeFilters = Object.entries(lastFilters);
    return (
      <section className={s.leadingCard} aria-label="Live product discovery">
        <div className={s.cardHeaderRow}>
          <span className={s.badgeEvaluating}>
            {finished ? "Completed · No exact match" : busy ? "Evaluating candidates" : "Awaiting certainty"}
          </span>
          <span className={s.contextMeta}>
            {candidates !== null ? `${candidates} match${candidates === 1 ? "" : "es"}` : "Interpreting"}
          </span>
        </div>

        <div className={s.preCommitCard}>
          <span className={s.attrKey}>{leading ? "Current leading candidate" : "Search status"}</span>
          <div className={s.leadingSku}>{leading ? `Candidate ${leading}` : finished ? "No match" : "Scanning pool…"}</div>
          <p className={s.emptyCopy}>
            {finished
              ? final || "No product matched all requested constraints."
              : "ShelfSense waits to commit until later words cannot alter the leading match."}
          </p>
          {activeFilters.length > 0 && (
            <div className={s.slotList} style={{ justifyContent: "flex-start", marginTop: 10 }}>
              {activeFilters.map(([k, v]) => (
                <span key={k} className={s.slotTag}>
                  {k === "max_price" ? `budget < ${rupees(v)}` : `${k}: ${v}`}
                </span>
              ))}
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className={s.leadingCard} aria-label="Product discovery standby">
      <div className={s.cardHeaderRow}>
        <span className={s.badgeEvaluating}>Discovery Standby</span>
        <span className={s.contextMeta}>{activeShop ? `${activeShop.products} products` : "Connecting…"}</span>
      </div>

      <div className={s.emptyBox}>
        <ShelfSenseSymbol size={34} />
        <h2 className={s.emptyTitle}>Leading recommendation appears here</h2>
        <p className={s.emptyCopy}>
          Start typing or speaking below. ShelfSense tracks your requirements word by word and locks in a product as
          soon as it is safe to commit.
        </p>
        {activeShop && activeShop.slots.length > 0 && (
          <div className={s.slotList} aria-label="Catalogue slots">
            {activeShop.slots.map((slot) => (
              <span key={slot} className={s.slotTag}>
                {slot}
              </span>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
