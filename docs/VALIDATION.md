# Validation after the constraint and commitment fixes

Date: 30 November 2026.

## What changed

- Final selection keeps explicit category, colour, brand, size and budget filters. It returns no match when the request is impossible.
- Small, zero, negative and decimal budgets are parsed without rounding up the limit. Currency labels and size cues remain separate, including “UK 10 INR 3000”.
- Default early commits require a unique match and two consecutive settled filler words. Speech and safe modes require three. Values, cues, clause breaks and unknown words reset that run. A budget amount or a previous correction cannot bypass the rule.
- A full result page cannot prove uniqueness. Final retrieval uses the complete filters when the early pool is incomplete.
- Shopping vocabulary now covers the previously failing compounds. Truly unknown, ambiguous product words require semantic resolution or produce no match.
- Remote search results must belong to the counted local pool that meets the hard filters. The API and both pages clear a final no-match instead of restoring a prior product.

## Benchmark results

| Dataset | Requests | Accuracy | Wrong commits | Score |
|---|---:|---:|---:|---:|
| dev | 300 | 1.000 | 0 | 40.95 |
| stress | 600 | 1.000 | 0 | 40.65 |
| holdout-regression | 600 | 1.000 | 0 | 40.44 |
| vocabulary-regression | 300 | 1.000 | 0 | 40.67 |
| electronics | 300 | 1.000 | 0 | 40.79 |
| dev-without-punctuation | 300 | 1.000 | 0 | 40.95 |

The complete matrix has 60 configurations: six datasets, five mode names, and offline or mock fallback. All 24,000 request executions have accuracy 1.000 and zero wrong commits. These are repeated local cases across configurations, not 24,000 independent hidden cases. To save the matrix locally, run `python3 tools/benchmark.py --all-modes --mock --out submission/benchmark_results.json`. The `submission/` folder is excluded from Git.

The old public-dev score was 44.3, with 7.4% earliness. It is now 40.9, with 1.7% earliness. This is a deliberate safety trade-off. The score floor changed from 44.2 to 40.8. The accuracy floor increased from 0.99 to 1.0. Holdout and electronics tests no longer allow one wrong commit.

The former unseen-word dataset is now a vocabulary regression set. Its aliases have been added to the language pack. Its improved result does not demonstrate universal understanding of new words. The supplied holdout set has also informed fixes.

## Additional generated cases

A separate 1,000-request run used seed 20261130. It reached accuracy 0.999 with zero wrong commits. The remaining case says “in grey blue denim jeans” but labels the target as grey. The parser takes the later colour, blue. No blue item meets the other hard filters, so it returns no match. No label or generator was changed to hide this result.

## Checks

- 67 Python tests pass on Python 3.10, 3.12, 3.13 and the local Python 3.14 runtime.
- Two frontend regression tests pass.
- Frontend lint, TypeScript checks and the production static build pass.
- The official public-dev evaluator and quality gate pass. Saved per-request outputs were regenerated.
- All 18 service tests pass against the built frontend.
- The Docker image builds and passes health, API-key, budget, correction, vocabulary and static-asset checks. It exits with status 0 after graceful shutdown.
- A Chrome UI check shows no product for the ₹100 request. The “low tops” request returns P0086 at ₹4,449 with the correct navy colour and size 7.
- The abstract and architecture PDFs were regenerated and visually checked. Each is one page.

## Limits

Zero observed wrong commits is not a guarantee against arbitrary future corrections. The live Rezolve service still requires the team's API key and knowledge-base id. Stand-in tests do not establish live semantic quality. The competition's hidden tests and administrative submission are outside this local validation.
