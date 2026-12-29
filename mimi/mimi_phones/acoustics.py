"""Select one reference set by spectrum. Optional stationary noise acts on references only."""
from pathlib import Path
import wave

import numpy as np
from scipy.io import wavfile
from scipy.signal import welch

from .bank import ReferenceOverlap, check_no_split_leakage
from .dsp import read_wav_pcm16


def select_bank(features, banks):
    """Median nearest central vowel phase distance on loud frames, independent of labels."""
    shape = features["shape"][(features["rel_db"] >= -6) & (features["db"] > -62)]
    scores = {}
    for name, bank in banks.items():
        if not set("aiueo").issubset(bank["phones"]):
            if len(banks) > 1:
                raise ValueError("competing reference sets must contain all five voiced vowels")
            continue
        if len(shape):
            templates = np.vstack([bank["phones"][p]["templates"]["shape"][2:5] for p in "aiueo"])
            distances = np.abs(shape[:, None] - templates).mean(axis=2).min(axis=1)
            scores[name] = float(np.median(distances))
    selected = min(scores, key=scores.get) if scores else next(iter(banks))
    return banks[selected], dict(selected=selected, median_distance_db=scores,
                                 frames_used=len(shape) if scores else 0, bank_sha256=banks[selected]["bank_sha256"])


def read_clip(path, minimum=0.1):
    with wave.open(str(path)) as wav:
        if wav.getframerate() <= 0 or not minimum <= wav.getnframes() / wav.getframerate() <= 30:
            raise ValueError(f"expected {minimum}–30 seconds")
    return read_wav_pcm16(path)


def contrast_db(wav):
    """Total to quiet-fifth power ratio. Not a measurement of clean speech SNR."""
    power = np.mean(wav["samples"].reshape(-1, wav["hop_samples"]) ** 2, axis=1)
    quiet = power[power <= np.quantile(power, 0.20)]
    return float(np.clip(10 * np.log10((power.mean() + 1e-14) / (quiet.mean() + 1e-14)), 0, 60))


def _exact_excerpt(a, b):
    # Steady noise often has no variable envelope windows to compare.
    if a["sr"] != b["sr"]:
        return False
    short, long = sorted([a["samples"], b["samples"]], key=len)
    return short.tobytes() in long.tobytes()


def background_profile(path, files, external=()):
    """Learn color from separate room tone and relative level from this recording session."""
    room = read_clip(path, minimum=0.5)
    if room["clipped_samples"]:
        raise ValueError("clipped calibration")
    sr = room["sr"]
    freq, psd = welch(room["samples"], sr, nperseg=sr // 50)
    if not np.any(psd > 0):
        raise ValueError("silent calibration")
    sig = room["leakage_signature"]
    provenance = dict(wav_sha256s=[room["wav_sha256"]], window_envelopes=sig["windows"],
                      whole_envelopes=[] if sig["whole_env"] is None else [sig["whole_env"]])
    def independent(file, wav):
        if _exact_excerpt(room, wav):
            raise ReferenceOverlap("calibration overlaps a recording")
        check_no_split_leakage(dict(provenance=provenance), [dict(resolved_wav_path=file)])

    for record in external:
        file = record["resolved_wav_path"]
        independent(file, read_wav_pcm16(file))
    ratios = []
    valid = 0
    for file in files:
        try:
            wav = read_clip(file)
        except (ValueError, wave.Error, EOFError, OSError):
            continue  # fit.py records each rejected clip separately
        independent(file, wav)
        valid += 1
        power = np.mean(wav["samples"].reshape(-1, wav["hop_samples"]) ** 2, axis=1)
        low, high = np.quantile(10 * np.log10(np.maximum(power, 1e-12)), [0.10, 0.90])
        if high - low >= 6:
            ratios.append(contrast_db(wav))
    if not valid:
        raise ValueError("no valid calibration targets")
    return freq, psd, float(np.median(ratios)) if ratios else 0.0, room["wav_sha256"]


def color_references(records, profile, folder):
    """Fresh Gaussian phases, original label grid, one common headroom factor per mix."""
    freq, psd, ratio, _ = profile
    rng = np.random.default_rng(97531)
    result = []
    for index, record in enumerate(records):
        sr, signal = wavfile.read(record["resolved_wav_path"])
        if signal.dtype != np.int16 or signal.ndim != 1:
            raise ValueError("reference must be mono PCM16")
        n = len(signal)
        spectrum = np.fft.rfft(rng.standard_normal(n))
        color = np.interp(np.fft.rfftfreq(n, 1 / sr), freq, psd, right=0)
        noise = np.fft.irfft(spectrum * np.sqrt(color), n=n)
        if not noise.std():
            raise ValueError("calibration has no energy in reference band")
        mixed = signal + noise * (signal.std() * 10 ** (-ratio / 20) / noise.std())
        mixed /= max(1, np.abs(mixed).max() / 32750)
        path = Path(folder) / f"matched-{index}.wav"
        wavfile.write(path, sr, np.rint(mixed).astype("<i2"))
        result.append({**record, "resolved_wav_path": str(path)})
    return result
