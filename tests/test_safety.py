"""Regression cases for hard constraints, late corrections and unfamiliar shopping words."""
import sys
import unittest
from dataclasses import replace
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "agent"))

from agent import Agent  # noqa: E402
from catalogue import CatalogueSearch, Profile  # noqa: E402
from parser import parse  # noqa: E402
from policy import CommitPolicy  # noqa: E402


class CountedSearch:
    def __init__(self, profile):
        self.searcher = CatalogueSearch(profile)
        self.searches = 0

    def search(self, query="", filters=None, k=10):
        self.searches += 1
        return self.searcher.search(query, filters, k)

    def record_search(self, n=1):
        self.searches += n


class Safety(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.profile = Profile.load(ROOT / "starter_kit/ps1-anticipatory-commerce/catalogue.csv")

    def run_request(self, text, mode="auto", profile=None, rezolve=None):
        profile = profile or self.profile
        policy = CommitPolicy()
        policy.mode = mode
        agent = Agent(CountedSearch(profile), profile=profile, policy=policy, rezolve=rezolve)
        agent.start("regression")
        commits = []
        for word in text.split():
            out = agent.observe(word)
            if out.get("commit"):
                commits.append(out["commit"])
        return agent.finish(), commits, agent

    def test_impossible_budgets_never_return_an_over_budget_product(self):
        for amount in (-1, 0, 5, 75, 100, 4448.9):
            with self.subTest(budget=amount):
                final, commits, _ = self.run_request(f"navy Loomsy sneakers size 7 under {amount} please")
                self.assertIsNone(final)
                self.assertEqual(commits, [])

    def test_exact_budget_boundary_is_inclusive(self):
        final, _, _ = self.run_request("navy Loomsy sneakers size 7 under 4449 please")
        self.assertEqual(final, "P0086")

    def test_impossible_brand_and_late_colour_are_not_silently_removed(self):
        for text in ("Strydo black dress under 5000 please", "Tanaro grey jeans size 36 under 1500 actually blue"):
            with self.subTest(text=text):
                final, _, _ = self.run_request(text)
                self.assertIsNone(final)

    def test_unavailable_size_is_not_silently_removed(self):
        for cue in ("size", "size:"):
            with self.subTest(cue=cue):
                final, _, _ = self.run_request(f"navy Loomsy sneakers {cue} 99 under 4500 please")
                self.assertIsNone(final)

    def test_budget_and_postposed_size_cues_stay_separate(self):
        cases = [("budget eight hundred, size 8, I mean size 7", 800, "7"),
                 ("6000 at most 8 UK", 6000, "8"), ("6 number 6000 tak", 6000, "6"),
                 ("small size ek hazaar tak", 1000, "S"), ("my budget is 700 size eight", 700, "8"),
                 ("28 inch waist INR 2000", 2000, "28"), ("3000 at most. one more thing size 8", 3000, "8"),
                 ("UK 10 INR 3000", 3000, "10"), ("1600 bucks 34 inch waist", 1600, "34"),
                 ("under 75 rupees 7 UK", 75, "7")]
        for text, budget, size in cases:
            with self.subTest(text=text):
                filters = parse(text.split(), final=True).known()
                self.assertEqual(filters["max_price"], budget)
                self.assertEqual(filters["size"], size)

    def test_budget_before_correction_does_not_trigger_a_commit(self):
        profile = Profile.load(ROOT / "tests/catalogues/electronics/catalogue.csv",
                               ROOT / "tests/catalogues/electronics/config.json")
        text = "hi, I want from Orbix golden 5g phone with 64GB budget 35k actually, make it in blue thanks"
        for mode in ("auto", "next", "speech", "safe", "instant"):
            with self.subTest(mode=mode):
                final, commits, _ = self.run_request(text, mode=mode, profile=profile)
                self.assertEqual(final, "E0062")
                self.assertTrue(all(pid == final for pid in commits), commits)

    def test_one_word_of_a_purpose_is_not_a_complete_closing_phrase(self):
        text = ("could you show me gray tone size 8 not over 7000 from Pacevo kicks for daily wear. "
                "no, change that to uk size 7 ty")
        final, commits, _ = self.run_request(text)
        self.assertEqual(final, "P0131")
        self.assertTrue(all(pid == final for pid in commits), commits)

    def test_multiple_corrections_do_not_commit_on_the_first_replacement(self):
        final, commits, _ = self.run_request(
            "navy Loomsy sneakers size 7 under 4500 actually size 8 no wait size 9 for my brother")
        self.assertEqual(final, "P0088")
        self.assertTrue(all(pid == final for pid in commits), commits)

    def test_product_phrases_are_not_repaired_to_unrelated_filters(self):
        for phrase in ("low tops", "skate shoes", "tank tops"):
            with self.subTest(phrase=phrase):
                filters = parse(f"navy {phrase}".split(), final=True).known()
                self.assertEqual(filters["colour"], "navy")
                self.assertEqual(filters["category"], "t-shirts" if phrase == "tank tops" else "sneakers")

    def test_unfamiliar_modifiers_do_not_hide_a_known_product_phrase(self):
        final, commits, _ = self.run_request("commuter-friendly navy Loomsy plimsolls size 7 under 4500")
        self.assertEqual(final, "P0086")
        self.assertEqual(commits, [])

    def test_truly_unknown_product_word_does_not_pick_an_arbitrary_category(self):
        final, commits, _ = self.run_request("navy qzvprx under 4500 please")
        self.assertIsNone(final)
        self.assertEqual(commits, [])

    def test_remote_results_cannot_override_hard_filters(self):
        class Remote:
            calls = 0

            def search(self, *args, **kwargs):
                self.calls += 1
                return ["missing-id", "P0086"]

        remote = Remote()
        final, _, agent = self.run_request("navy Loomsy sneakers size 7 under 100 please", rezolve=remote)
        self.assertIsNone(final)
        self.assertGreater(remote.calls, 0)
        self.assertIsNone(agent.fallback_log[-1][2])
        self.assertGreaterEqual(agent.tools.searches, remote.calls + 1)

    def test_valid_remote_result_can_resolve_an_unknown_product_word(self):
        class Remote:
            calls = 0

            def search(self, *args, **kwargs):
                self.calls += 1
                return ["P0086"]

        final, _, _ = self.run_request("navy qzvprx size 7 under 4500", rezolve=Remote())
        self.assertEqual(final, "P0086")

    def test_final_search_finds_a_product_beyond_the_early_result_limit(self):
        rows = [dict(self.profile.rows[0], product_id=f"X{i}", size=str(i), price=100 + i) for i in range(250)]
        profile = replace(self.profile, rows=rows)
        text = f"{rows[-1]['brand']} {rows[-1]['colour']} {rows[-1]['category']} size 249 under 400"
        final, _, agent = self.run_request(text, profile=profile)
        self.assertEqual(final, "X249")
        self.assertEqual(agent.tools.searches, 2)


if __name__ == "__main__":
    unittest.main()
