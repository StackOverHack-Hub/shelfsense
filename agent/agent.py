"""Anticipatory shopping agent for AgentX Challenge 1.

    python ../starter_kit/ps1-anticipatory-commerce/evaluate.py --agent agent.py

How it works, per word:
  1. Re-parse the prefix into filters (parser.py).
  2. As soon as category and colour are known, run ONE counted search for them and keep the
     returned products as candidates. Later words (brand, size, budget) narrow the candidates
     locally, so no further searches are needed unless a correction changes category or colour.
  3. Keep a unique match provisional. A later constraint can invalidate it, and a correction can
     replace it. A full result page cannot establish that the match is unique.
  4. Commit only after the safety gate in policy.py accepts a run of settled filler words.
finish() re-reads the whole request and returns only a product that meets the hard filters.

Rezolve Labs semantic search (rezolve.py) is the fallback for requests the parser could not read
cleanly: its category was not understood or was inferred from a generic word. Resolved local
answers never call it, and it never triggers an early commit.
With no REZOLVE_API_KEY configured the agent runs fully offline.
"""
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from lexicon import FILLER  # noqa: E402
from parser import Vocab, default_vocab, parse  # noqa: E402
from policy import CommitPolicy  # noqa: E402
from rezolve import RezolveClient, RezolveError  # noqa: E402

SEARCH_K = 200          # bounded early pool; a full page is not proof of uniqueness
BUDGET_SHARE = 0.87     # typical target price / stated budget (median over dev, stress and holdout)
GUESS_SOFT = os.environ.get("AGENT_GUESS_SOFT", "1") != "0"
GUESS_WEIGHT = float(os.environ.get("AGENT_GUESS_WEIGHT", 0.75))   # = most of one matching word


def _grams(word):
    w = f"#{word}#"
    return {w[i:i + 3] for i in range(len(w) - 2)}


def _overlap(a, b):
    """Share of a's trigrams found in b: 1.0 for an exact word, ~0.6 for "sneaks" in "sneakers"."""
    score = len(a & b) / len(a) if a else 0.0
    return score if score >= 0.5 else 0.0


_TEXT_CACHE = {}


def _product_grams(profile, row):
    """Trigram sets of every word in the product's text columns, computed once per product."""
    key = (id(profile), row[profile.id])
    if key not in _TEXT_CACHE:
        text = " ".join(str(v) for k, v in row.items() if isinstance(v, str) and k != profile.id)
        _TEXT_CACHE[key] = [_grams(w) for w in set(re.findall(r"[a-z0-9]+", text.lower())) if len(w) >= 3]
    return _TEXT_CACHE[key]


def _fits(product, filters, price_col="price"):
    for k, v in filters.items():
        if k == "max_price":
            if product.get(price_col) is None or product[price_col] > v:
                return False
        elif str(product.get(k, "")).lower() != str(v).lower():
            return False
    return True


class Agent:
    def __init__(self, tools, policy=None, max_searches=None, rezolve="env", vocab=None, profile=None):
        """vocab / profile: the shop's catalogue (catalogue.Profile); default: SHELFSENSE_CATALOGUE or the kit."""
        self.tools = tools
        self.vocab = vocab or (Vocab(profile) if profile else default_vocab())
        self.profile = pr = self.vocab.profile
        self.search_slots = tuple(pr.search_slots)
        self.relax_order = tuple(pr.relax_order)
        self.policy = policy or CommitPolicy()
        self.max_searches = max_searches if max_searches is not None else self.policy.max_searches
        if rezolve == "env":
            if os.environ.get("REZOLVE_MOCK"):          # local stand-in, for testing the wiring only
                from rezolve_mock import MockRezolve
                rezolve = MockRezolve(pr)
            else:
                rezolve = RezolveClient.from_env()
        self.rezolve = rezolve
        self.fallback_log = []                          # (request id, reason, answer) per Rezolve call

    def start(self, request_id):
        self.request_id = request_id
        self.words = []
        self.pools = {}           # values of the search slots -> products returned by the search
        self.fits = {}            # (pool, reading) -> products that fit
        self.searches = 0
        self.committed = None
        self.unique = None        # product id that alone fits the current reading
        self.held = 0             # words that unique product has held since it appeared
        self.prev_filters = {}
        self.punctuated = False   # has this request shown any punctuation yet (typed text vs raw speech)
        self.fallback_log = []

    # ------------------------------------------------------------ searching

    def _pool(self, f, query, allow_search=True):
        """Products matching the search slots of reading f (one counted search per distinct key)."""
        key = tuple(f.get(s) for s in self.search_slots)
        if not all(key):
            return None
        if key not in self.pools:
            if not allow_search or self.searches >= self.max_searches:
                return None
            self.searches += 1
            self.pools[key] = self.tools.search(query, dict(zip(self.search_slots, key)), k=SEARCH_K)
        return self.pools[key]

    def _candidates(self, p, allow_search=True):
        f = p.known()
        pool = self._pool(f, " ".join(self.words), allow_search)
        if pool is None or len(pool) >= SEARCH_K:
            return None
        key = (id(pool), p.key())          # the same reading over the same pool: same products
        if key not in self.fits:
            self.fits[key] = [x for x in pool if _fits(x, f, self.profile.price)]
        return self.fits[key]

    # ------------------------------------------------------------ protocol

    def observe(self, word):
        self.words.append(word)
        p = parse(self.words, vocab=self.vocab)
        # report the best guess, counting a number that may still grow ("under two thousand ...");
        # decisions below use the cautious reading p, which leaves it out until it is complete
        # (the two readings differ only while something is still growing, i.e. while p is pending)
        full = parse(self.words, final=True, vocab=self.vocab) if p.pending else p
        out = {"filters": full.known(), "confidence": 0.0}
        if self.committed:
            return out
        clause_end = bool(re.search(r"[.,!?;:]$", word))
        self.punctuated = self.punctuated or clause_end

        # a slot changing value (a correction) resets everything we believed
        changed = any(self.prev_filters.get(k) not in (None, v) for k, v in p.known().items())
        # a budget amount completed with this word ("... two thousand five hundred | for"): spoken
        # numbers stay open until the next word, so they land one word late
        budget_landed = "max_price" in p.known() and "max_price" not in self.prev_filters
        self.prev_filters = p.known()

        # words the parser did not understand, or only guessed at, rule out an early commit
        cands = self._candidates(p) if not (p.unknown or p.guessed) else None
        if cands is not None and len(cands) == 1 and not changed:
            pid = cands[0][self.profile.id]
            if pid == self.unique:
                # only plain filler ("for my brother", "thanks", "please") counts as the request
                # winding down; new values and cue words do not
                settled = p.last_kind == "filler" and not clause_end and not p.pending and not p.open_correction
                self.held = self.held + 1 if settled else 0
            else:
                self.unique, self.held = pid, 0
        else:
            self.unique, self.held = None, 0

        # for live displays; the evaluator ignores these keys
        out["candidates"] = len(cands) if cands is not None else None
        out["leading"] = self.unique
        out["unknown"] = list(p.unknown)

        if self.unique:
            conf = self.policy.confidence(p, self.held, clause_end=clause_end, punctuated=self.punctuated,
                                          budget_landed=budget_landed)
            out["confidence"] = conf
            if conf >= self.policy.threshold:
                self.committed = self.unique
                out["commit"] = self.unique
        return out

    def finish(self):
        p = parse(self.words, final=True, vocab=self.vocab)
        filters = p.known()
        local, hits, clean = self._local_answer(p, filters)
        category = self.vocab.category
        if clean or self.rezolve is None or (local and filters.get(category) and category not in p.inferred):
            return local
        return self._rezolve_answer(p, filters, {x[self.profile.id] for x in hits}) or local

    def _local_answer(self, p, filters):
        """Keep every explicit constraint. Only an inferred category is a preference.

        If an early pool is absent or incomplete, search with all final filters. Never remove
        a budget, size, brand or colour to manufacture an answer to an impossible request.
        """
        pr = self.profile
        self._budget = filters.get("max_price")
        cat = self.vocab.category
        self._guess = None
        if GUESS_SOFT and cat and cat in p.inferred:
            # a category guessed from a generic word ("shoes", "footwear", "tops") is a preference
            # for the tie-break, not a filter: the shopper may mean any kind of shoe
            self._guess = filters[cat]
            filters = {k: v for k, v in filters.items() if k != cat}
        pool = self._pool(filters, " ".join(self.words))
        hits = [x for x in pool if _fits(x, filters, pr.price)] if pool is not None else []
        if pool is None or len(pool) >= SEARCH_K:
            if self.searches >= self.max_searches:
                return None, [], False
            self.searches += 1
            pool = self.tools.search(" ".join(self.words), filters, k=SEARCH_K)
            hits = [x for x in pool if _fits(x, filters, pr.price)]
        must = [s for s in self.search_slots if s != self.vocab.category]
        clean = len(hits) == 1 and all(filters.get(s) for s in must)
        if not hits:
            return None, [], False
        # A price heuristic cannot explain an unknown product word. Let semantic search resolve
        # the meaning, or return no match when the remaining filters are still ambiguous.
        if p.unknown and not filters.get(cat) and len(hits) > 1:
            return None, hits, False
        return self._best(hits)[pr.id], hits, clean

    def _rezolve_answer(self, p, filters, local_ids):
        """Ask semantic search with trusted filters, then validate its ids against the local pool."""
        cat = self.vocab.category
        sure = {k: v for k, v in filters.items() if not (GUESS_SOFT and k == cat and cat in p.inferred)}
        reason = "no category" if not filters.get(cat) else \
            "guessed category" if cat not in sure else "no unique local match"
        before = self.rezolve.calls
        try:
            ids = self.rezolve.search(" ".join(self.words), sure, limit=3)
        except RezolveError:
            ids = []
        finally:                                         # every external call counts, retries included
            if self.rezolve.calls > before:
                self.tools.record_search(self.rezolve.calls - before)
        agree = [i for i in ids if i in local_ids]
        # Remote results are proposals. Accept only products from the counted, locally validated
        # pool. A stale ID or an API that ignores filters must not bypass the shopper's budget.
        answer = agree[0] if agree else None
        self.fallback_log.append((self.request_id, reason, answer))
        return answer

    def _best(self, hits):
        """Several products fit what was understood: pick the one the request describes best.
        1. Word match against the product's own text (title, category, description...), fuzzy so
           that an unknown word still counts ("sneaks" ~ sneakers, "joggers" ~ jogging).
        2. Then the price: shoppers name a budget a little above what they mean to pay (target
           price / budget: median 0.87 over 1,143 requests), so nearest to that share wins."""
        pr = self.profile
        said = [w for w in re.findall(r"[a-z0-9]+", " ".join(self.words).lower())
                if len(w) >= 3 and w not in FILLER and not w.isdigit()]
        budget = self._budget

        def score(x):
            grams = _product_grams(pr, x)
            match = sum(max((_overlap(_grams(w), g) for g in grams), default=0.0) for w in said)
            near = -abs(x[pr.price] / budget - BUDGET_SHARE) if budget else -x[pr.price] / 1e9
            guess = GUESS_WEIGHT if self._guess and x.get(self.vocab.category) == self._guess else 0.0
            return round(match + guess, 2), near
        return max(hits, key=score)
