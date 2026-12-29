"""MIMI reference selection and background checks. Run python3 mimi/test_acoustics.py."""

from pathlib import Path
import tempfile
import unittest
import json
import sys
from unittest.mock import patch

import numpy as np
from scipy.io import wavfile

if __package__:
    from .mimi_phones import acoustics, bank, dsp, search
else:
    from mimi_phones import acoustics, bank, dsp, search


class Acoustics(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        rng = np.random.default_rng(7109)
        self.room = rng.integers(-2000, 2001, 16000, dtype=np.int16)
        self.room_path = self.write("room", self.room)
        self.target = self.write("target", np.r_[rng.normal(0, 200, 5120), rng.normal(0, 4000, 10880)])

    def write(self, name, samples):
        path = self.folder / (name + ".wav")
        wavfile.write(path, 16000, np.asarray(samples, dtype="<i2"))
        return path

    def test_calibration_cannot_be_a_target_or_its_excerpt(self):
        scaled = self.write("scaled", self.room * 2)
        excerpt = self.write("part", self.room[1600:9600])
        for target in (self.room_path, scaled, excerpt):
            with self.subTest(target=target.name), self.assertRaises(bank.ReferenceOverlap):
                acoustics.background_profile(self.room_path, [self.target, target])

    def test_withheld_input_does_not_set_mix_or_leak_into_external(self):
        quiet = self.write("quiet", np.zeros(16000))
        reference = acoustics.background_profile(self.room_path, [self.target])
        mixed = acoustics.background_profile(self.room_path, [quiet, self.target])
        self.assertEqual(reference[2], mixed[2])
        with self.assertRaises(bank.ReferenceOverlap):
            acoustics.background_profile(self.room_path, [self.target],
                                         [dict(resolved_wav_path=self.room_path)])

    def test_calibration_rejects_silence_clipping_and_short_recordings(self):
        for name, pcm in [("silence", np.zeros(16000)), ("clip", np.r_[-32768, self.room[1:]]),
                          ("short", self.room[:7999])]:
            with self.subTest(name=name), self.assertRaises(ValueError):
                acoustics.background_profile(self.write(name, pcm), [self.target])

    def test_reference_mix_is_reproducible_and_preserves_labels_and_inputs(self):
        original = self.write("original", np.tile([32767, -32768, 100, 0], 2001))
        files = [self.room_path, self.target, original]
        before = [p.read_bytes() for p in files]
        profile = acoustics.background_profile(self.room_path, [self.target])
        ref = dict(resolved_wav_path=str(original), phones=[dict(symbol="a", start_sample=0, end_sample=8000)])
        out = []
        for i in range(2):
            folder = self.folder / str(i)
            folder.mkdir()
            mixed, = acoustics.color_references([ref], profile, folder)
            self.assertEqual(mixed["phones"], [dict(symbol="a", start_sample=0, end_sample=8000)])
            rate, data = wavfile.read(mixed["resolved_wav_path"])
            self.assertEqual((rate, data.dtype, len(data)), (16000, np.dtype("<i2"), 8004))
            self.assertLessEqual(np.abs(data.astype(np.int32)).max(), 32750)
            self.assertGreater(np.std(data[3::4]), 0)
            out.append(data)
        np.testing.assert_array_equal(*out)
        self.assertEqual(ref["resolved_wav_path"], str(original))
        self.assertEqual([p.read_bytes() for p in files], before)

    def test_selector_only_scores_loud_frames_and_central_vowel_phases(self):
        def candidate(name, distance):
            template = np.zeros((7, 24))
            template[2:5] = distance
            phones = {p: dict(templates=dict(shape=template)) for p in "aiueo"}
            return dict(phones=phones, bank_sha256=name)

        banks = {"standard": candidate("A", 5), "lower": candidate("B", 1)}
        feats = dict(shape=np.zeros((5, 24)), rel_db=np.array([0, -6, -3, -7, 0]),
                     db=np.array([-10, -16, -13, -17, -62]))
        # One loud outlier and two ineligible frames favor the other bank.
        feats["shape"][2:] = 5
        chosen, trace = acoustics.select_bank(feats, banks)
        self.assertIs(chosen, banks["lower"])
        self.assertEqual(trace["frames_used"], 3)
        self.assertEqual(trace["median_distance_db"], {"standard": 5.0, "lower": 1.0})
        self.assertEqual(trace["bank_sha256"], "B")
        feats["db"][:] = -80
        chosen, trace = acoustics.select_bank(feats, banks)
        self.assertIs(chosen, banks["standard"])
        self.assertEqual(trace["median_distance_db"], {})
        self.assertEqual(trace["frames_used"], 0)
        del banks["lower"]["phones"]["u"]
        with self.assertRaisesRegex(ValueError, "five voiced vowels"):
            acoustics.select_bank(feats, banks)

    def test_stationary_target_is_audited_as_withheld(self):
        # Exercise the real evidence/export path with a small separate bank.
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        try:
            import fit
        finally:
            sys.path.pop(0)
        inputs = self.folder / "inputs"
        inputs.mkdir()
        self.write("inputs/steady", np.random.default_rng(123).integers(-1200, 1201, 16000))
        ref = dict(wav_path=self.target.name, recording_id="r", source_recording_id="r",
                   speaker_id="s", sentence_id="u", label_source="manual",
                   phones=[dict(symbol="a", start_sample=5120, end_sample=16000)])
        manifest = self.folder / "set.jsonl"
        manifest.write_text(json.dumps(ref))
        output = self.folder / "analysis"
        args = ["fit.py", str(inputs), str(output), "--analyze-only",
                "--background", str(self.room_path), "--references", str(manifest)]
        with patch.object(sys, "argv", args):
            fit.main()
        evidence, = json.loads((output / "evidence.json").read_text())
        self.assertEqual(evidence["acoustics"]["frames_used"], 0)
        self.assertEqual(evidence["segments"], [
            dict(lo=0, hi=100, status="uncertain", symbol=None, status_reason="low_contrast")])
        self.assertFalse((output / "local.voicelaws.json").exists())

    def test_band_guard_can_raise_only_the_silence_cost(self):
        ref = dict(resolved_wav_path=str(self.target), recording_id="r", source_recording_id="r",
                   speaker_id="s", sentence_id="u", label_source="manual",
                   phones=[dict(symbol="a", start_sample=5120, end_sample=16000)])
        trained = bank.train_bank([ref])
        cfg = search.SearchConfig().resolved(trained)
        compiled = search._compile_bank_arrays(trained, cfg)
        feats = dsp.measure_wav(self.room_path, measure_background=True)
        excess = feats.pop("band_excess_db")
        self.assertEqual(excess.shape, (feats["n_frames"],))
        self.assertTrue(np.isfinite(excess).all())

        def costs():
            return search.build_segment_cost_tables(feats, compiled, cfg, include_non_speech=True,
                                                    include_component_sums=False)

        plain = costs()
        feats["band_excess_db"] = np.zeros_like(excess)
        feats["band_excess_db"][25] = 100
        raised = costs()
        sil = plain["sil_idx"]
        for i, label in enumerate(plain["state_labels"]):
            a, b = plain["costs"][:, :, i], raised["costs"][:, :, i]
            if i != sil:
                np.testing.assert_array_equal(a, b, err_msg=label)
            else:
                self.assertGreater(b[26, 1], a[26, 1])
                self.assertAlmostEqual(b[25, 1], a[25, 1])
                self.assertAlmostEqual(b[27, 1], a[27, 1])


if __name__ == "__main__":
    unittest.main()
