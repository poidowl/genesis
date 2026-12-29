"""Input integrity checks. Run with python3 mimi/test_integrity.py."""

from pathlib import Path
import tempfile
import unittest
import wave

import numpy as np

if __package__:
    from .mimi_phones.bank import train_bank
    from .mimi_phones.dsp import measure_wav
    from .mimi_phones.search import analyze_waveform
else:
    from mimi_phones.bank import train_bank
    from mimi_phones.dsp import measure_wav
    from mimi_phones.search import analyze_waveform


class InputIntegrity(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "ref.wav"
        self.write(14000 * np.sin(np.arange(1650) * 0.12))

    def write(self, pcm):
        with wave.open(str(self.path), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(16000)
            w.writeframes(np.asarray(pcm, dtype="<i2").tobytes())

    def train(self, *spans):
        return train_bank([dict(
            resolved_wav_path=str(self.path), recording_id="r", source_recording_id="r",
            speaker_id="s", sentence_id="u", label_source="manual",
            phones=[dict(symbol=s, start_sample=a, end_sample=b) for s, a, b in spans],
        )])

    def test_truncated_wav_is_not_evidence(self):
        # The header declares 1650 samples but only 960 exist.
        self.path.write_bytes(self.path.read_bytes()[:44 + 2 * 960])
        with self.assertRaisesRegex(ValueError, "Truncated WAV"):
            self.train(("k", 1000, 1650))

    def test_no_frame_reuse_or_padding(self):
        for spans in [[("a", 0, 9), ("k", 9, 110)], [("k", 1600, 1650)],
                      [("a", 0, 80), ("i", 80, 160)]]:
            with self.subTest(spans=spans), self.assertRaisesRegex(ValueError, "10 ms grid"):
                self.train(*spans)

    def test_half_hop_ties_reserve_unique_frames(self):
        # The first boundary must round up and the last one down.
        refs = self.train(("a", 0, 80), ("i", 80, 1520), ("k", 1520, 1650))
        exact = self.train(("a", 0, 160), ("i", 160, 1440), ("k", 1440, 1600))
        self.assertEqual(refs["phones"], exact["phones"])

    def test_clipping_matches_at_both_rails(self):
        bank = self.train(("a", 0, 800), ("k", 800, 1600))
        pcm = np.tile([-32768, -32760, -32759, 0, 32759, 32760, 32767, 0], 200)
        self.write(pcm)
        self.assertEqual(measure_wav(self.path)["diagnostics"]["clipped_samples"], 800)
        result = analyze_waveform(pcm / 32768.0, 16000, bank)
        self.assertEqual(result["diagnostics"]["clipped_samples"], 800)


if __name__ == "__main__":
    unittest.main()
