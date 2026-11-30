# ShelfSense agent (Challenge 1: Anticipatory Commerce)

The agent uses Python 3.10+ and the standard library. It does not read development or test labels at run time.

```bash
python3 starter_kit/ps1-anticipatory-commerce/evaluate.py --agent agent/agent.py
make benchmarks
python3 tools/benchmark.py --all-modes --mock --out submission/benchmark_results.json
```

## Request processing

1. Parse each arriving word with the words that came before it. Extract category, colour, size, budget and brand. A later value replaces an earlier value.
2. When category and colour are known, make a counted search. Cache its results. Use later filters to narrow this pool.
3. Treat a unique match as provisional. Require two consecutive settled filler words before an early commit. A new value, cue, unknown word or clause break resets this count. A budget number or an earlier correction never causes an immediate commit.
4. At the end, parse the full request again. Keep every explicit filter. Return no match when no product meets those filters. Do not drop the budget, size, brand or colour.

An early result page can contain at most 200 products. A full page cannot prove uniqueness. The agent waits and makes a counted final search with all filters in this case. It does not inspect catalogue rows to bypass search accounting.

The confidence field is a binary commit gate. It is not a calibrated probability. No early decision can guarantee that an arbitrary later correction will never arrive. Zero wrong commits below means zero observed in these local tests.

## Settings

- `AGENT_WAIT_WORDS`: at least 2 settled filler words. A larger value delays early commits.
- `AGENT_COMMIT_MODE=auto`: the default conservative rule. `speech` and `safe` require at least 3 settled filler words. The old `next` and `instant` names remain compatible aliases for `auto`. They no longer bypass safety checks.
- `AGENT_MAX_SEARCHES`: local retrieval limit per request, default 3. External calls and retries are counted separately.
- `SHELFSENSE_CATALOGUE` and `SHELFSENSE_CONFIG`: catalogue CSV and optional synonym configuration.

## Local results

| Dataset | Requests | Accuracy | Wrong commits | Score |
|---|---:|---:|---:|---:|
| Public dev | 300 | 1.000 | 0 | 40.9 |
| Stress | 600 | 1.000 | 0 | 40.7 |
| Holdout regression | 600 | 1.000 | 0 | 40.4 |
| Vocabulary regression | 300 | 1.000 | 0 | 40.7 |
| Electronics, with synonym config | 300 | 1.000 | 0 | 40.8 |

The former dev score was 44.3. The conservative policy gives up earliness to reduce wrong commits. Public-dev earliness is now 1.7%, compared with 7.4% before this change. Final accuracy remains 1.000. The dev score gate is now 40.8, with full accuracy and zero wrong commits required.

These datasets have been used during development. The former unseen-word set now tests vocabulary regression. Its aliases are in the language pack, so its 1.000 accuracy is not evidence of understanding every new word. The generated holdout set has also informed fixes. Use the benchmark command above to save all modes, speech-style requests and mock-fallback results to a local file. The `submission/` folder is excluded from Git.

## Unfamiliar words

The language pack includes common shopping terms such as plimsolls, tank tops, tunic, shacket and bookbag. Exact compound phrases take precedence over their individual words. This prevents terms such as “skate shoes” from changing an explicit colour through typo repair.

Unknown modifiers do not remove known filters. If the product category is still unresolved and several products fit, the agent returns no match unless semantic search resolves the request. A budget-based ranking rule alone cannot explain an unknown product word.

A category inferred from a generic word such as “footwear” remains a preference. Explicit category, colour, size, brand and budget filters remain hard constraints.

## Any catalogue

`catalogue.py` detects the id, title, price and filter columns from a CSV. It builds vocabulary from the catalogue values, language packs and the shop's synonym config. Each shop has its own vocabulary.

```bash
python3 tools/build_profile.py shop/catalogue.csv --out shop/config.json
python3 tools/evaluate_catalogue.py shop/catalogue.csv --config shop/config.json --data shop/requests.jsonl
```

The electronics example uses different columns and storage values such as 128GB. Its small config supplies customer terms such as “mobile”. New shops still need tests and may need their own synonyms.

## Rezolve Labs fallback

The client is off until `REZOLVE_API_KEY` is configured. Setup also needs the catalogue knowledge-base id.

```bash
python3 tools/rezolve_setup.py
python3 tools/rezolve_setup.py --check "navy kicks size 7"
```

Semantic search runs only at the end of an unresolved request. Every HTTP attempt is counted. A remote result is accepted only when its id belongs to the counted local pool that meets the hard filters. Unknown ids and over-budget products are rejected. A resolved local category keeps its local answer.

`REZOLVE_MOCK=1` uses a local stand-in. It tests the fallback connection and filter checks. It does not measure the live service. Live API operation and semantic quality still require the team's credentials.
