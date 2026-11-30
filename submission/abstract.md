# ShelfSense: product search while the shopper is still speaking

**AgentX Challenge 1: Anticipatory Commerce** · code: https://github.com/YASHCHAUDHARI007/shelfsense

**Impact.** Shoppers give requests in fragments. They add budgets, change sizes and mix Hindi with English. ShelfSense reads each word, searches early and keeps candidate products ready. It makes an early commitment only after a unique match stays stable. It checks the complete request before it returns the final answer.

**Results.** On the 300-request public development set, ShelfSense scores 40.9 against the baseline's 20.0. Final accuracy is 1.000, with zero wrong commits and 1.04 searches per request. Mean earliness is 1.7% of the request. All five final filters match the labels. The 600-request stress set, 600-request holdout regression set, 300-request vocabulary set and 300-request electronics set also reach accuracy 1.000 with zero wrong commits. These are local regression results. The vocabulary and holdout sets have informed development; they do not prove hidden-test performance.

**Innovation.** Search and commitment are separate decisions. One counted category-and-colour search supplies a candidate pool. Later filters narrow that pool. A full result page cannot establish uniqueness, so final retrieval uses every hard filter when needed. The parser uses catalogue vocabulary, shopping aliases, typo repair and Hinglish number rules. Exact product phrases prevent errors such as reading “skate shoes” as the colour “slate”.

The commit policy requires two consecutive settled filler words. Unknown words, open corrections, new values and clause breaks prevent or reset that wait. A completed budget or a previous correction does not cause an immediate commit. This policy gives up earliness: the former development score was 44.3. It reduces the measured wrong commits on holdout and electronics from one each to zero.

Final validation preserves explicit category, colour, brand, size and budget constraints. An impossible request returns no match. Remote results must pass the same checks. A truly unknown product word with several possible matches needs semantic search; a price heuristic alone is not sufficient.

**Cost estimate.** The offline agent makes no language-model API calls. The saved development run reports per-word latency and searches. These figures measure agent processing, not complete HTTP or speech-recognition latency. For planning, assume ₹4 per core-hour: one continuously running core costs ₹2,880 for 720 hours. This estimate excludes storage, traffic and external-service charges. Rezolve usage depends on fallback frequency and the account's credit terms.

**Build.** Python standard-library agent and HTTP service; catalogue profiles; a Next.js demo; transcript revision handling; API keys, rate limits, metrics, OpenAPI and Docker. There are 67 Python tests and two frontend regression tests. CI checks accuracy, wrong commits, benchmarks and builds. The Rezolve Labs setup and semantic-search client are implemented and tested locally. Live service validation still needs the team's credentials.
