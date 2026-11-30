"""Run all local Challenge 1 benchmarks without changing starter-kit data.

    python3 tools/benchmark.py --out submission/benchmark_results.json
    python3 tools/benchmark.py --all-modes --mock --out /tmp/benchmark-matrix.json

The mock tests fallback wiring only. These local regression sets are not the competition's
hidden evaluation. Expanded vocabulary has been developed against the vocabulary set.
"""
import argparse
import json
import platform
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "agent"))

from catalogue import Profile  # noqa: E402
from evaluate_catalogue import score  # noqa: E402
from evaluate import summarise  # noqa: E402
from policy import CommitPolicy  # noqa: E402
from rezolve_mock import MockRezolve  # noqa: E402


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path)
    ap.add_argument("--all-modes", action="store_true")
    ap.add_argument("--mock", action="store_true")
    args = ap.parse_args()
    kit = Profile.load(ROOT / "starter_kit/ps1-anticipatory-commerce/catalogue.csv")
    electronics = Profile.load(ROOT / "tests/catalogues/electronics/catalogue.csv",
                               ROOT / "tests/catalogues/electronics/config.json")
    sources = [("dev", kit, "starter_kit/ps1-anticipatory-commerce/dev.jsonl"),
               ("stress", kit, "tests/stress/stress.jsonl"),
               ("holdout-regression", kit, "tests/stress/holdout.jsonl"),
               ("vocabulary-regression", kit, "tests/stress/novel_words.jsonl"),
               ("electronics", electronics, "tests/catalogues/electronics/requests.jsonl")]
    datasets = [(name, profile, [json.loads(line) for line in (ROOT / path).read_text().splitlines() if line.strip()])
                for name, profile, path in sources]
    speech = []
    for req in datasets[0][2]:
        # Keep decimal points and digit separators inside amounts such as 2.5k and 2,000.
        words = [re.sub(r"(?<!\d)[.,!?;:]|[.,!?;:](?!\d)", "", word) for word in req["words"]]
        speech.append(dict(req, words=words, text=" ".join(words)))
    datasets.append(("dev-without-punctuation", kit, speech))
    rows = []
    for name, profile, requests in datasets:
        modes = ("auto", "speech", "safe", "next", "instant") if args.all_modes else ("auto",)
        for mode in modes:
            for backend in (("offline", "mock") if args.mock else ("offline",)):
                policy = CommitPolicy()
                policy.mode = mode
                remote = MockRezolve(profile) if backend == "mock" else None
                results, latency = score(profile, requests, rezolve=remote, policy=policy)
                summary = summarise(results)
                elapsed = sorted(latency)
                row = dict(dataset=name, mode=mode, backend=backend, **summary,
                           word_ms_mean=1000 * sum(elapsed) / len(elapsed),
                           word_ms_p95=1000 * elapsed[int(.95 * (len(elapsed) - 1))],
                           fallback_calls=remote.calls if remote else 0)
                rows.append(row)
                print(f"{name:26} {mode:7} {backend:7} n={summary['requests']:4} "
                      f"accuracy={summary['accuracy']:.3f} wrong={summary['wrong_commits']} "
                      f"early={summary['early_share']:.1%} searches={summary['searches']:.2f} "
                      f"score={summary['score']:.2f}", flush=True)
    report = {"python": platform.python_version(), "platform": platform.platform(),
              "scope": "Local regression results; no hidden tests or live Rezolve calls.", "results": rows}
    if args.out:
        args.out.write_text(json.dumps(report, indent=2) + "\n")
    failed = [row for row in rows if row["accuracy"] != 1.0 or row["wrong_commits"]]
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
