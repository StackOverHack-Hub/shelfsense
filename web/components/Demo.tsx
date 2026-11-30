"use client";
/**
 * ShelfSense AI Command Centre — Three-Zone Application Shell
 *
 * Zones:
 * - Zone A (`.navRail`): Narrow 72px persistent navigation rail (`Discover`, `Analytics`,
 *   `History`) plus live API status dot. Every item maps to real session state.
 * - Zone B (`.contextSidebar`): 324px shopping context & intelligence sidebar housing the
 *   live word stream, 5 extracted filters, chronological AI activity, and metrics/diagnostics.
 *   Collapsible on tablet and mobile via the `Session Context` toggle button.
 * - Zone C (`.workspace`): Primary discovery workspace featuring the headline, category cards,
 *   natural-language shopping input + microphone control, hybrid product discovery card, and
 *   data-driven SVG analytical visualisations.
 */
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { api, type Mode, type Product, type ShopInfo } from "@/lib/api";
import { emptyView, reduce, rupees } from "@/lib/view";
import { useSpeech } from "@/hooks/useSpeech";
import { CategoryIcon, ShelfSenseSymbol } from "./BrandMark";
import {
  CandidatePoolChart,
  ConfidenceHistoryChart,
  ConfidenceRingChart,
  FilterProgressChart,
} from "./Charts";
import {
  ContextFilters,
  ContextMetrics,
  ContextTimeline,
  ContextWordStream,
  ProductDiscovery,
} from "./Panels";
import s from "./demo.module.css";

const WORD_GAP_MS = 320;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const cx = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(" ");

type NavTab = "discover" | "analytics" | "history";

interface HistoryEntry {
  id: string;
  query: string;
  shop: string;
  mode: Mode;
  product: Product | null;
  committedAt: number | null;
  words: number;
  searches: number;
}

const SHOP_DESCRIPTIONS: Record<string, string> = {
  fashion: "Sneakers, running shoes, apparel, sizing & colourways.",
  electronics: "Smartphones, laptops, tablets, storage tiers & audio.",
};

const EXAMPLE_HINTS: Record<string, string> = {
  fashion: "Example: show me navy Loomsy sneakers size 7 under 5000",
  electronics: "Example: Nexo blue mobile with 256 gigs under 50k",
};

const MODES: { value: Mode; label: string }[] = [
  { value: "auto", label: "auto (speech-safe)" },
  { value: "next", label: "next (punctuated)" },
  { value: "speech", label: "speech (strictest)" },
];

export default function Demo() {
  const [view, dispatch] = useReducer(reduce, emptyView);
  const [shops, setShops] = useState<ShopInfo[]>([]);
  const [shop, setShop] = useState("");
  const [mode, setMode] = useState<Mode>("auto");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [apiStatus, setApiStatus] = useState<"connecting" | "connected" | "error">("connecting");
  const [tab, setTab] = useState<NavTab>("discover");
  const [contextOpen, setContextOpen] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  const session = useRef<string | null>(null);
  const busyRef = useRef(false);
  const speech = useSpeech();

  const hint = useCallback((t: string, error = false) => dispatch({ type: "hint", text: t, error }), []);

  useEffect(() => {
    api
      .shops()
      .then((list) => {
        setShops(list);
        setShop((cur) => cur || list[0]?.name || "");
        setApiStatus("connected");
      })
      .catch((e) => {
        setApiStatus("error");
        hint(`Cannot reach the ShelfSense API: ${message(e)}`, true);
      });

    return () => {
      if (session.current) api.drop(session.current).catch(() => {});
    };
  }, [hint]);

  const claim = () => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    return true;
  };

  const release = () => {
    busyRef.current = false;
    setBusy(false);
  };

  const newSession = async (targetShop = shop) => {
    if (session.current) api.drop(session.current).catch(() => {});
    session.current = null;
    dispatch({ type: "reset" });
    session.current = (await api.start(targetShop, mode)).session;
    return session.current;
  };

  const finish = async (id: string, queryText: string, targetShop = shop) => {
    const out = await api.finish(id);
    session.current = null;
    dispatch({ type: "finish", out });
    setHistory((prev) => [
      {
        id,
        query: queryText,
        shop: targetShop,
        mode,
        product: out.final ?? out.committed,
        committedAt: out.committed_at,
        words: out.words,
        searches: out.searches,
      },
      ...prev.slice(0, 14),
    ]);
  };

  const stream = async (request: string, targetShop = shop) => {
    if (!request.trim() || !claim()) return;
    setTab("discover");
    try {
      const id = await newSession(targetShop);
      hint("Streaming your request word by word to ShelfSense…");
      for (const word of request.trim().split(/\s+/)) {
        dispatch({ type: "update", out: await api.words(id, [word]) });
        await sleep(WORD_GAP_MS);
      }
      await finish(id, request.trim(), targetShop);
      hint("");
    } catch (e) {
      hint(`Error: ${message(e)}`, true);
    } finally {
      release();
    }
  };

  const sample = async () => {
    if (busyRef.current || !shop) return;
    try {
      const [first] = await api.samples(shop, 1);
      if (first) {
        setText(first);
        await stream(first);
      }
    } catch (e) {
      hint(`Error: ${message(e)}`, true);
    }
  };

  const toggleMic = async () => {
    if (speech.listening) {
      speech.stop();
      return;
    }
    if (!claim()) return;
    setTab("discover");
    let id: string;
    try {
      id = await newSession();
    } catch (e) {
      hint(`Error: ${message(e)}`, true);
      release();
      return;
    }
    hint("Listening… speak naturally, then pause or tap the mic to finish.");
    let sending: Promise<void> = Promise.resolve();
    speech.start({
      onTranscript: (said, final) => {
        setText(said);
        const words = said.split(/\s+/);
        sending = sending
          .then(async () => {
            const out = await api.transcript(id, said, false);
            dispatch({ type: "update", out, pending: final ? null : words[words.length - 1] });
          })
          .catch((e) => hint(`Error: ${message(e)}`, true));
      },
      onError: (m) => hint(m, true),
      onEnd: async (said) => {
        await sending;
        try {
          if (said) {
            dispatch({ type: "update", out: await api.transcript(id, said, true) });
            await finish(id, said);
          }
          hint("");
        } catch (e) {
          hint(`Error: ${message(e)}`, true);
        } finally {
          release();
        }
      },
    });
  };

  const clearSession = () => {
    if (busyRef.current) return;
    if (session.current) {
      api.drop(session.current).catch(() => {});
      session.current = null;
    }
    setText("");
    hint("");
    dispatch({ type: "reset" });
  };

  const activeShop = shops.find((sh) => sh.name === shop);
  const lastFilters = view.steps.at(-1)?.filters;
  const filtersConfirmed = view.commitAt !== null || view.finished;
  const activeFilterCount = lastFilters ? Object.keys(lastFilters).length : 0;

  const sessionBadge = speech.listening
    ? "Listening"
    : view.commitAt !== null
      ? "Committed"
      : busy
        ? "Streaming"
        : view.finished
          ? "Done"
          : "Ready";

  return (
    <div className={s.appShell}>
      {/* ZONE A: Slim Navigation Sidebar */}
      <aside className={s.navRail} aria-label="Primary navigation">
        <div className={s.navTop}>
          <div className={s.navBrand} title="ShelfSense AI Command Centre">
            <ShelfSenseSymbol size={34} />
          </div>

          <nav className={s.navItems} aria-label="Workspace views">
            <button
              type="button"
              className={cx(s.navBtn, tab === "discover" && s.navBtnActive)}
              onClick={() => setTab("discover")}
              aria-current={tab === "discover" ? "page" : undefined}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" strokeLinecap="round" />
              </svg>
              <span>Discover</span>
            </button>

            <button
              type="button"
              className={cx(s.navBtn, tab === "analytics" && s.navBtnActive)}
              onClick={() => setTab("analytics")}
              aria-current={tab === "analytics" ? "page" : undefined}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" strokeLinecap="round" />
              </svg>
              <span>Analytics</span>
            </button>

            <button
              type="button"
              className={cx(s.navBtn, tab === "history" && s.navBtnActive)}
              onClick={() => setTab("history")}
              aria-current={tab === "history" ? "page" : undefined}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M3 3v5h5M12 7v5l3 2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>History</span>
            </button>
          </nav>
        </div>

        <div className={s.navBottom}>
          <div
            className={s.apiIndicator}
            role="status"
            title={
              apiStatus === "connected"
                ? `ShelfSense API connected (${shops.length} catalogues)`
                : apiStatus === "error"
                  ? "ShelfSense API unreachable"
                  : "Connecting to API…"
            }
            aria-label={apiStatus === "connected" ? "API connected" : "API status"}
          >
            <span
              className={cx(
                s.statusDot,
                apiStatus === "connected" && s.statusDotLive,
                apiStatus === "error" && s.statusDotError,
              )}
            />
          </div>
        </div>
      </aside>

      {/* ZONE B: Shopping Context & Live Intelligence Sidebar */}
      <aside
        className={cx(s.contextSidebar, contextOpen && s.contextSidebarOpen)}
        aria-label="Shopping context and live intelligence"
      >
        <div className={s.contextHeader}>
          <div className={s.contextTitleWrap}>
            <h2 className={s.contextTitle}>Session Context</h2>
            <span className={s.contextSub}>{shop ? `${shop} · ${mode}` : "Initialising"}</span>
          </div>
          <span
            className={cx(
              s.statePill,
              (busy || speech.listening) && s.statePillActive,
              view.commitAt !== null && s.statePillSuccess,
            )}
          >
            {sessionBadge}
          </span>
        </div>

        <ContextWordStream steps={view.steps} commitAt={view.commitAt} pending={view.pending} />
        <ContextFilters
          filters={lastFilters}
          previous={view.prevFilters}
          filterHistory={view.filterHistory}
          confirmed={filtersConfirmed}
          hasSteps={view.steps.length > 0}
        />
        <ContextTimeline view={view} busy={busy} speechListening={speech.listening} />
        <ContextMetrics view={view} mode={mode} shopName={shop} busy={busy} />
      </aside>

      {/* ZONE C: Main Discovery Workspace */}
      <main className={s.workspace}>
        <div className={s.topBar}>
          <div className={s.topBarLeft}>
            <span className={s.topBarTitle}>
              ShelfSense ·{" "}
              {tab === "discover"
                ? "AI Shopping Discovery"
                : tab === "analytics"
                  ? "Session Analytics & Inference"
                  : "Session Query History"}
            </span>
            <button
              type="button"
              className={s.contextToggleBtn}
              onClick={() => setContextOpen((o) => !o)}
              aria-expanded={contextOpen}
            >
              {contextOpen ? "Hide Context" : `Context (${activeFilterCount} filters)`}
            </button>
          </div>

          <div className={s.topBarControls}>
            <label htmlFor="commit-mode" className={s.modeLabel}>
              Commit Policy
            </label>
            <select
              id="commit-mode"
              className={s.modeSelect}
              aria-label="Commit mode"
              value={mode}
              disabled={busy || speech.listening}
              onChange={(e) => setMode(e.target.value as Mode)}
            >
              {MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {tab === "discover" && (
          <>
            {/* Headline & Category Cards */}
            <div className={s.heroRow}>
              <div>
                <p className={s.eyebrow}>
                  <span className={s.eyebrowDot} aria-hidden="true" />
                  YOUR INTELLIGENT SHOPPING ASSISTANT
                </p>
                <h1 className={s.heroTitle}>
                  Find what you mean. <span className={s.heroAccent}>Not just what you search.</span>
                </h1>
                <p className={s.heroSub}>
                  Describe what you&apos;re looking for. ShelfSense understands your requirements as you speak.
                </p>
              </div>
            </div>

            <div className={s.categoryRow} role="group" aria-label="Shopping categories">
              {shops.map((sh) => {
                const selected = shop === sh.name;
                const desc =
                  SHOP_DESCRIPTIONS[sh.name.toLowerCase()] ?? `Attributes: ${sh.slots.slice(0, 4).join(", ")}.`;
                return (
                  <button
                    key={sh.name}
                    type="button"
                    disabled={busy || speech.listening}
                    aria-pressed={selected}
                    onClick={() => {
                      if (shop !== sh.name) {
                        setShop(sh.name);
                        hint("");
                        dispatch({ type: "reset" });
                      }
                    }}
                    className={cx(s.categoryCard, selected && s.categoryCardSelected)}
                  >
                    <div className={s.categoryTop}>
                      <span className={s.categoryNameRow}>
                        <CategoryIcon shop={sh.name} />
                        <span className={s.categoryName}>{sh.name}</span>
                      </span>
                      {selected ? (
                        <span className={s.selectedBadge}>Selected</span>
                      ) : (
                        <span className={s.countBadge}>{sh.products} items</span>
                      )}
                    </div>
                    <p className={s.categoryDesc}>{desc}</p>
                  </button>
                );
              })}
            </div>

            {/* Prominent Natural-Language Input */}
            <section
              className={cx(
                s.inputCard,
                (text.trim().length > 0 || (busy && !speech.listening)) && s.inputCardTyping,
                speech.listening && s.inputCardListening,
              )}
              aria-label="Shopping request input"
            >
              <div className={s.inputHeader}>
                <span className={s.inputModeTag}>
                  {speech.listening ? "Voice input active" : busy ? "Streaming words" : "Natural-language input"}
                </span>
                {speech.listening ? (
                  <span className={s.listeningStatus} role="status">
                    <span className={s.waveform} aria-hidden="true">
                      <span className={s.waveBar} />
                      <span className={s.waveBar} />
                      <span className={s.waveBar} />
                      <span className={s.waveBar} />
                    </span>
                    Listening…
                  </span>
                ) : (
                  <span className={s.exampleHint}>Enter submits · Shift+Enter new line</span>
                )}
              </div>

              <div className={s.textareaWrap}>
                <textarea
                  className={s.textarea}
                  rows={2}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      stream(text);
                    }
                  }}
                  placeholder="Tell us what you're looking for..."
                  aria-label="Shopping request"
                  autoComplete="off"
                />
              </div>

              <div className={s.inputFooter}>
                <div className={s.inputButtons}>
                  <button
                    type="button"
                    className={cx(s.micBtn, speech.listening && s.micBtnRecording)}
                    onClick={toggleMic}
                    disabled={!speech.supported || (busy && !speech.listening)}
                    title={speech.supported ? "Speak your request" : "Speech recognition requires Chrome or Edge"}
                    aria-label={speech.listening ? "Stop listening" : "Speak a request"}
                    aria-pressed={speech.listening}
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      aria-hidden="true"
                    >
                      <rect x="9" y="2" width="6" height="12" rx="3" />
                      <path d="M5 10a7 7 0 0 0 14 0M12 17v5" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    className={s.btnPrimary}
                    onClick={() => stream(text)}
                    disabled={busy || !text.trim()}
                  >
                    {busy && !speech.listening ? "Analyzing…" : "Find Product"}
                  </button>

                  <button type="button" className={s.btnSecondary} onClick={sample} disabled={busy || !shop}>
                    Try a sample
                  </button>

                  {(view.steps.length > 0 || text.length > 0) && !busy && (
                    <button type="button" className={s.btnDestructiveGhost} onClick={clearSession}>
                      Clear
                    </button>
                  )}
                </div>

                {!view.steps.length && (
                  <span className={s.exampleHint}>
                    {EXAMPLE_HINTS[shop.toLowerCase()] ?? "Describe brand, category, colour, size, or budget"}
                  </span>
                )}
              </div>

              {(view.hint || view.hintError) && (
                <div className={view.hintError ? s.hintError : s.hint} role="status">
                  {view.hint}
                </div>
              )}
            </section>

            {/* Discovery Results + Analytical Visualisations */}
            <div className={s.discoveryGrid}>
              <ProductDiscovery view={view} activeShop={activeShop} busy={busy} />
              <div className={s.chartsStack}>
                <ConfidenceRingChart view={view} />
                <CandidatePoolChart steps={view.steps} commitAt={view.commitAt} />
                <FilterProgressChart filters={lastFilters} confirmed={filtersConfirmed} />
              </div>
            </div>
          </>
        )}

        {tab === "analytics" && (
          <section aria-label="Session analytics">
            <div className={s.chartsGridWide}>
              <CandidatePoolChart steps={view.steps} commitAt={view.commitAt} />
              <ConfidenceHistoryChart steps={view.steps} commitAt={view.commitAt} />
              <ConfidenceRingChart view={view} />
              <FilterProgressChart filters={lastFilters} confirmed={filtersConfirmed} />
            </div>
          </section>
        )}

        {tab === "history" && (
          <section aria-label="Session query history">
            {history.length === 0 ? (
              <div className={s.emptyBox}>
                <ShelfSenseSymbol size={34} />
                <h2 className={s.emptyTitle}>No completed queries in this session yet</h2>
                <p className={s.emptyCopy}>
                  Run a shopping request or try a sample in Discover. Completed queries will appear here for quick
                  comparison and one-click replay.
                </p>
              </div>
            ) : (
              <div className={s.historyList}>
                {history.map((item, idx) => (
                  <div key={`${item.id}-${idx}`} className={s.historyItem}>
                    <div>
                      <div className={s.historyQuery}>&ldquo;{item.query}&rdquo;</div>
                      <div className={s.historyMeta}>
                        {item.shop} · {item.mode} · {item.words} words · {item.searches} searches ·{" "}
                        {item.product ? `${item.product.title} (${rupees(item.product.price)})` : "No match"}
                        {item.committedAt !== null ? ` · committed #${item.committedAt}` : ""}
                      </div>
                    </div>
                    <button
                      type="button"
                      className={s.btnSecondary}
                      disabled={busy}
                      onClick={() => {
                        setShop(item.shop);
                        setText(item.query);
                        stream(item.query, item.shop);
                      }}
                    >
                      Replay
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
