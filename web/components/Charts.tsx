/**
 * ShelfSense Analytical Visualisations (Solid-Colour Neo-Tech SVGs)
 *
 * Every chart renders strictly from real session data (`View.steps`, `View.confidence`,
 * `View.candidates`, `View.commitAt`, `View.ms`). When no request has been streamed yet,
 * charts display an explicit awaiting-input state instead of fabricating sample data.
 *
 * Strictly zero gradients: uses solid fills (#536DFE, #243B64, #B9D8F2, #27845B, #EAF0F8).
 */
import type { Filters, Step } from "@/lib/api";
import { meanMs, rupees, type View } from "@/lib/view";
import s from "./demo.module.css";

const cx = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(" ");

/**
 * Chart A: Candidate Pool Narrowing (Vertical Bar Chart)
 * Plots how many products remained in the candidate pool across search steps.
 */
export function CandidatePoolChart({ steps, commitAt }: { steps: Step[]; commitAt: number | null }) {
  // Keep every step that reported a non-null candidate count, showing up to the last 10 points
  const points = steps
    .filter((st): st is Step & { candidates: number } => st.candidates !== null && st.candidates !== undefined)
    .slice(-10);

  if (points.length === 0) {
    return (
      <div className={s.chartCard}>
        <div className={s.chartHead}>
          <div>
            <h3 className={s.chartTitle}>Candidate Pool Distribution</h3>
            <p className={s.chartSub}>Matching catalogue items per word</p>
          </div>
          <span className={s.chartBadge}>–</span>
        </div>
        <div className={s.chartEmpty}>Stream a query to visualise candidate narrowing.</div>
      </div>
    );
  }

  const maxVal = Math.max(1, ...points.map((p) => p.candidates));
  const width = 320;
  const height = 132;
  const padL = 28;
  const padR = 8;
  const padT = 16;
  const padB = 24;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const slotW = plotW / points.length;
  const barW = Math.min(24, Math.max(8, slotW * 0.58));

  return (
    <div className={s.chartCard}>
      <div className={s.chartHead}>
        <div>
          <h3 className={s.chartTitle}>Candidate Pool Distribution</h3>
          <p className={s.chartSub}>Remaining matches across words</p>
        </div>
        <span className={s.chartBadge}>{points.at(-1)?.candidates ?? 0} left</span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className={s.chartSvg}
        role="img"
        aria-label="Bar chart of candidate product counts over streamed words"
      >
        {/* Minimal horizontal baseline and midpoint reference line */}
        <line x1={padL} y1={padT + plotH} x2={width - padR} y2={padT + plotH} stroke="#DCE4EF" strokeWidth="1" />
        <line
          x1={padL}
          y1={padT + plotH / 2}
          x2={width - padR}
          y2={padT + plotH / 2}
          stroke="#EAF0F8"
          strokeWidth="1"
          strokeDasharray="3 3"
        />

        {/* Y-axis min/max labels */}
        <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="9.5" fill="#929EAE" fontFamily="var(--font-mono)">
          {maxVal}
        </text>
        <text x={padL - 5} y={padT + plotH} textAnchor="end" fontSize="9.5" fill="#929EAE" fontFamily="var(--font-mono)">
          0
        </text>

        {points.map((pt, i) => {
          const barH = Math.max(3, (pt.candidates / maxVal) * plotH);
          const x = padL + i * slotW + (slotW - barW) / 2;
          const y = padT + plotH - barH;
          const isCommit = commitAt !== null && pt.n === commitAt;
          const isLatest = i === points.length - 1;
          const fill = isCommit ? "#27845B" : isLatest ? "#536DFE" : "#B9D8F2";

          return (
            <g key={pt.n}>
              <title>{`Word #${pt.n} ("${pt.word}"): ${pt.candidates} candidates`}</title>
              <rect x={x} y={y} width={barW} height={barH} rx="3" fill={fill} />
              <text
                x={x + barW / 2}
                y={y - 4}
                textAnchor="middle"
                fontSize="9"
                fill="#243B64"
                fontFamily="var(--font-mono)"
              >
                {pt.candidates}
              </text>
              <text
                x={x + barW / 2}
                y={height - 6}
                textAnchor="middle"
                fontSize="9"
                fill="#68778D"
                fontFamily="var(--font-mono)"
              >
                #{pt.n}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Chart B: Agent Model Confidence Ring (Compact Donut Visualisation)
 * Clearly labelled as model confidence (distinct from product match quality).
 */
export function ConfidenceRingChart({ view }: { view: View }) {
  const hasData = view.steps.length > 0;
  const rawPct = hasData ? Math.round((view.commitAt !== null && view.confidence === 0 ? 1 : view.confidence) * 100) : 0;
  const pct = Math.max(0, Math.min(100, rawPct));
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (pct / 100) * circumference;
  const ringColor = view.commitAt !== null ? "#27845B" : pct >= 50 ? "#536DFE" : "#C48A32";

  return (
    <div className={s.chartCard}>
      <div className={s.chartHead}>
        <div>
          <h3 className={s.chartTitle}>Agent Model Confidence</h3>
          <p className={s.chartSub}>Commitment readiness score</p>
        </div>
        <span className={cx(s.chartBadge, view.commitAt !== null && s.chartBadgeSuccess)}>
          {view.commitAt !== null ? `Word #${view.commitAt}` : hasData ? "Evaluating" : "Standby"}
        </span>
      </div>

      <div className={s.donutRow}>
        <svg width="88" height="88" viewBox="0 0 88 88" role="img" aria-label={`Agent confidence ${pct}%`}>
          <circle cx="44" cy="44" r={radius} fill="none" stroke="#EAF0F8" strokeWidth="9" />
          {hasData && (
            <circle
              cx="44"
              cy="44"
              r={radius}
              fill="none"
              stroke={ringColor}
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              transform="rotate(-90 44 44)"
            />
          )}
          <text
            x="44"
            y="47"
            textAnchor="middle"
            fontSize="16"
            fontWeight="800"
            fill="#243B64"
            fontFamily="var(--font-heading)"
          >
            {hasData ? `${pct}%` : "–"}
          </text>
        </svg>

        <div className={s.donutMeta}>
          <div className={s.donutStatRow}>
            <span>Leading ID</span>
            <strong>{view.leading ?? view.card?.id ?? "None yet"}</strong>
          </div>
          <div className={s.donutStatRow}>
            <span>Searches used</span>
            <strong>{view.searches}</strong>
          </div>
          <div className={s.donutStatRow}>
            <span>Avg latency</span>
            <strong>{view.ms.length ? `${meanMs(view.ms)} ms` : "–"}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Chart C: Filter Extraction Progress (5 Core Dimensions Horizontal Visualisation)
 * Distinguishes detected/confirmed attributes from missing ones across Category,
 * Colour, Size, Budget, and Brand.
 */
export function FilterProgressChart({
  filters,
  confirmed,
}: {
  filters: Filters | undefined;
  confirmed: boolean;
}) {
  const active = filters ?? {};
  const dims = [
    { label: "Category", val: active.category ?? active.type },
    { label: "Colour", val: active.colour ?? active.color },
    { label: "Size", val: active.size ?? active.storage },
    { label: "Budget", val: active.max_price !== undefined ? `< ${rupees(active.max_price)}` : undefined },
    { label: "Brand", val: active.brand },
  ];
  const filledCount = dims.filter((d) => d.val !== undefined).length;

  return (
    <div className={s.chartCard}>
      <div className={s.chartHead}>
        <div>
          <h3 className={s.chartTitle}>Filter Extraction Progress</h3>
          <p className={s.chartSub}>5 core shopping attributes</p>
        </div>
        <span className={cx(s.chartBadge, filledCount > 0 && s.chartBadgeBrand)}>{filledCount} / 5</span>
      </div>

      <div className={s.progressList}>
        {dims.map((d) => {
          const present = d.val !== undefined;
          return (
            <div key={d.label} className={s.progressRow}>
              <span className={s.progressLabel}>{d.label}</span>
              <div className={s.progressTrack}>
                <div
                  className={cx(
                    s.progressFill,
                    present && (confirmed ? s.progressFillSuccess : s.progressFillBrand),
                  )}
                  style={{ width: present ? "100%" : "0%" }}
                />
              </div>
              <span className={s.progressVal}>{present ? String(d.val) : "Missing"}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Chart D: Confidence Trajectory Over Words (Solid Line Chart)
 * Visualises real `st.confidence` from word #1 through the latest word, marking
 * the exact early-commit step with a vertical indicator when present.
 */
export function ConfidenceHistoryChart({ steps, commitAt }: { steps: Step[]; commitAt: number | null }) {
  if (steps.length === 0) {
    return (
      <div className={s.chartCard}>
        <div className={s.chartHead}>
          <div>
            <h3 className={s.chartTitle}>Confidence Progression</h3>
            <p className={s.chartSub}>Real-time confidence per word</p>
          </div>
          <span className={s.chartBadge}>–</span>
        </div>
        <div className={s.chartEmpty}>Confidence trajectory updates live as words arrive.</div>
      </div>
    );
  }

  const width = 320;
  const height = 132;
  const padL = 30;
  const padR = 12;
  const padT = 16;
  const padB = 24;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const coords = steps.map((st, idx) => {
    const x = steps.length === 1 ? padL + plotW / 2 : padL + (idx / (steps.length - 1)) * plotW;
    const y = padT + plotH - Math.max(0, Math.min(1, st.confidence)) * plotH;
    return { x, y, st };
  });

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const commitPoint = commitAt !== null ? coords.find((c) => c.st.n === commitAt) : undefined;
  const peakMs = Math.max(...steps.map((st) => st.ms));

  return (
    <div className={s.chartCard}>
      <div className={s.chartHead}>
        <div>
          <h3 className={s.chartTitle}>Confidence Progression</h3>
          <p className={s.chartSub}>Peak word latency: {peakMs.toFixed(2)} ms</p>
        </div>
        <span className={s.chartBadge}>{steps.length} words</span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className={s.chartSvg}
        role="img"
        aria-label="Line chart of agent confidence across streamed words"
      >
        <line x1={padL} y1={padT + plotH} x2={width - padR} y2={padT + plotH} stroke="#DCE4EF" strokeWidth="1" />
        <line
          x1={padL}
          y1={padT + plotH / 2}
          x2={width - padR}
          y2={padT + plotH / 2}
          stroke="#EAF0F8"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="9.5" fill="#929EAE" fontFamily="var(--font-mono)">
          100%
        </text>
        <text x={padL - 5} y={padT + plotH} textAnchor="end" fontSize="9.5" fill="#929EAE" fontFamily="var(--font-mono)">
          0%
        </text>

        {/* Commit word marker */}
        {commitPoint && (
          <line
            x1={commitPoint.x}
            y1={padT}
            x2={commitPoint.x}
            y2={padT + plotH}
            stroke="#27845B"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
        )}

        {coords.length > 1 && (
          <polyline fill="none" stroke="#536DFE" strokeWidth="2.2" strokeLinejoin="round" points={polyline} />
        )}

        {coords.map((c) => {
          const isCommit = commitAt !== null && c.st.n === commitAt;
          return (
            <g key={c.st.n}>
              <title>{`Word #${c.st.n} ("${c.st.word}"): ${Math.round(c.st.confidence * 100)}% confidence · ${c.st.ms.toFixed(2)} ms`}</title>
              <circle
                cx={c.x}
                cy={c.y}
                r={isCommit ? 4.2 : 2.8}
                fill={isCommit ? "#27845B" : "#536DFE"}
                stroke="#FFFFFF"
                strokeWidth="1.2"
              />
            </g>
          );
        })}

        {/* First and latest word labels */}
        <text x={padL} y={height - 6} textAnchor="start" fontSize="9" fill="#68778D" fontFamily="var(--font-mono)">
          #1
        </text>
        {steps.length > 1 && (
          <text x={width - padR} y={height - 6} textAnchor="end" fontSize="9" fill="#68778D" fontFamily="var(--font-mono)">
            #{steps.at(-1)?.n}
          </text>
        )}
      </svg>
    </div>
  );
}
