"""Conservative commit gate shared by all supported modes.

A unique product is still provisional. A completed budget, punctuation in a greeting, or a
previous correction does not establish that the shopper is done. Require at least two
consecutive settled filler words after a unique match. Values, cues, unknown words and clause
breaks reset that run in Agent.observe(). A higher AGENT_WAIT_WORDS makes the gate stricter.

Speech and safe modes require at least three filler words. The old next and instant mode names
remain aliases for the conservative auto gate. None bypasses these safety checks.
This is a risk rule, not a calibrated probability or a guarantee about arbitrary future words.
"""
import os


class CommitPolicy:
    threshold = 1.0
    wait_words = max(2, int(os.environ.get("AGENT_WAIT_WORDS", 2)))
    max_searches = int(os.environ.get("AGENT_MAX_SEARCHES", 3))
    mode = os.environ.get("AGENT_COMMIT_MODE", "auto")

    def confidence(self, p, held, clause_end=False, punctuated=True, budget_landed=False):
        """Return a binary decision gate. Legacy context arguments do not relax the gate."""
        if p.pending or p.open_correction or clause_end or p.unknown or p.guessed:
            return 0.0
        required = max(3 if self.mode in ("speech", "safe") else 2, self.wait_words)
        return 1.0 if held >= required else 0.0
