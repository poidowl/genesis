"""Check segment inference against exhaustive search, independent of the corpora."""
from itertools import product
from pathlib import Path
import tempfile
import unittest

import numpy as np
from scipy.io import wavfile

from mimi_phones.bank import ReferenceOverlap
from mimi_phones.recognition import Model, decode, train, recognize, measure
from recognize import recognize_folder


class Recognition(unittest.TestCase):
    def test_viterbi_matches_all_partitions_and_labels(self):
        rng = np.random.default_rng(5)
        t = np.asarray([[0.1, 0.7], [1.5, 0.4]])
        d = rng.random((6, 2))
        model = Model(("_", "a"), None, None, None, None, t, d, {}, "full", 6)
        for _ in range(4):
            costs = rng.random((6, 2, 3))
            wanted = np.inf
            for split in product([0, 1], repeat=5):
                edges = [0, *(i for i in range(1, 6) if split[i-1]), 6]
                for path in product([0, 1], repeat=len(edges)-1):
                    total = t[path[-1], 0]
                    prev = 0
                    for lo, hi, label in zip(edges[:-1], edges[1:], path):
                        total += t[prev, label] + d[hi-lo-1, label]
                        for q, indices in enumerate(np.array_split(range(lo, hi), 3)):
                            total += costs[indices, label, q].sum()
                        prev = label
                    wanted = min(wanted, total)
            got = decode(model, costs)
            self.assertAlmostEqual(got["total"], wanted)
            accounted = sum(s["transition"] + s["duration"] + sum(s["phases"]) for s in got["segments"])
            self.assertAlmostEqual(accounted + got["exit_cost"], wanted)
            self.assertEqual([i for s in got["segments"] for i in range(s["lo"], s["hi"])], list(range(6)))

    def test_nonidentical_virtual_boundaries(self):
        t = np.array([[0., 7.], [3., 1.]])
        model = Model(("_", "a"), None, None, None, None, t, np.zeros((2, 2)), {}, "full", 6)
        costs = np.zeros((2, 2, 3))
        costs[0, 1, :] = costs[1, 0, :] = 100
        got = decode(model, costs)
        self.assertEqual(got["exit_cost"], 3)
        self.assertEqual(got["total"], 10)

    def test_silence_and_reference_overlap(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            a = np.sin(np.arange(2400) * 0.078)
            pcm = (13000 * np.pad(a, 800)).astype(np.int16)
            wavfile.write(folder / "example.wav", 16000, pcm)
            rec = dict(recording_id="ex", source_recording_id="ex", resolved_wav_path=folder / "example.wav",
                       phones=[dict(symbol=s, start_sample=lo, end_sample=hi)
                               for s, lo, hi in [("_",0,800), ("a",800,3200), ("_",3200,4000)]])
            model = train([rec])
            with self.assertRaises(ReferenceOverlap):
                recognize_folder(model, folder)
            wavfile.write(folder / "rest.wav", 16000, np.zeros_like(pcm))
            quiet = measure(folder / "rest.wav")
            for mode in ("full", "diagonal", "shared"):
                self.assertEqual(recognize(train([rec], covariance=mode), quiet)["status"], "low_contrast")
            with self.assertRaises(ValueError):
                train([{**rec, "phones": rec["phones"][1:2]}])
            with self.assertRaises(ValueError):
                train([rec], covariance="unknown")
