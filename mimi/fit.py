"""Offline Japanese WAV importer. Never read transcripts or write to the source tree."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile
import wave

import numpy as np

from mimi_phones.audit_rules import build_genesis_events
from mimi_phones.bank import ReferenceOverlap, check_no_split_leakage, load_manifest, train_bank
from mimi_phones.acoustics import background_profile, color_references, select_bank
from mimi_phones.dsp import measure_wav
from mimi_phones.search import _analyze_features

HERE = Path(__file__).resolve().parent


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="one consenting speaker, mono PCM16")
    parser.add_argument("output", type=Path, help="new private directory outside Git")
    refs = parser.add_mutually_exclusive_group()
    refs.add_argument("--standard-only", action="store_true", help="use only the original synthetic bank")
    refs.add_argument("--candidate-references", type=Path, metavar="MANIFEST.jsonl",
                      help="compete a separate, annotated reference set against both synthetic banks")
    parser.add_argument("--background", type=Path, metavar="ROOM.wav",
                        help="analysis only, independent stationary noise sample from the same environment")
    refs.add_argument("--references", type=Path, metavar="MANIFEST.jsonl",
                        help="use separate annotated recordings instead of bundled synthetic references")
    parser.add_argument("--analyze-only", action="store_true",
                        help="write only evidence, including when all phones are withheld")
    args = parser.parse_args()
    if args.background and not args.analyze_only:
        parser.error("--background requires --analyze-only (the input WAV still contains noise)")
    files = sorted(p for p in args.folder.iterdir()
                   if p.is_file() and not p.is_symlink() and p.suffix.lower() == ".wav")
    if not files:
        parser.error("no WAV files")
    out = args.output.resolve()
    if any((p / ".git" / "HEAD").exists() or (p / ".git").is_file() for p in out.parents):
        parser.error("choose an output outside Git")
    if out.exists():
        parser.error("output already exists")
    external = args.references or args.candidate_references
    banks = {}
    try:
        annotated = load_manifest(external) if external else []
        profile = background_profile(args.background, files, annotated) if args.background else None
        groups = [] if args.references else ["standard"] if args.standard_only else ["standard", "lower"]
        if external:
            groups.append("external")
        for group in groups:
            with tempfile.TemporaryDirectory() as tmp:
                if group == "external":
                    records = annotated
                    original = train_bank(records)
                    if args.candidate_references and not set("aiueo").issubset(original["phones"]):
                        raise ValueError("candidate must include all five voiced vowels")
                    # Check original references even if another bank would win.
                    for index, file in enumerate(files):
                        try:
                            check_no_split_leakage(original, [dict(resolved_wav_path=file)])
                        except ReferenceOverlap as exc:
                            parser.error(f"input #{index}: {exc}")
                        except (ValueError, wave.Error, EOFError, OSError):
                            continue  # malformed WAVs will be skipped below
                    if profile is None:
                        banks[group] = original
                        continue
                else:
                    records = json.loads(subprocess.check_output(["node", HERE / "references.mjs", tmp, group]))
                if profile:
                    records = color_references(records, profile, tmp)
                banks[group] = train_bank(records)
    except (ValueError, KeyError, TypeError, wave.Error, EOFError, OSError) as exc:
        parser.error(f"invalid references or background: {exc}")
    out.mkdir(mode=0o700, parents=True)

    targets = None
    if external and not args.analyze_only:
        preset = HERE.parent / "concepts/genesis/quickstart/presets/orphan.voicelaws.json"
        targets = set(json.loads(preset.read_text(encoding="utf-8"))["A"]["targets"])

    records, evidence = [], []
    fields = ("lo", "hi", "status", "symbol", "top_candidate", "status_reason",
              "closure", "phase_fit", "shared_cost")
    for index, file in enumerate(files):
        try:
            with wave.open(str(file)) as wav:
                if not wav.getframerate() or not 0.1 <= wav.getnframes() / wav.getframerate() <= 30:
                    raise ValueError("expected 0.1–30 seconds")
            features = measure_wav(file, measure_background=bool(profile))
            bank, trace = select_bank(features, banks)
            trace["clipped_samples"] = features["diagnostics"]["clipped_samples"]
            if profile:
                trace.update(background_sha256=profile[3], reference_mix_db=profile[2])
            # A nearly stationary clip does not establish a foreground. Withhold
            # the entire span rather than calling it a pause or inventing phones.
            low, high = np.quantile(features["db"], [0.10, 0.90])
            trace["spread_db"] = float(high - low)
            if profile and high - low < 6:
                result = dict(alerts=[], segments=[dict(lo=0, hi=features["n_frames"],
                              start_sample=features["origin_sample"], end_sample=features["analyzed_end_sample"],
                              status="uncertain", symbol=None, status_reason="low_contrast")])
            else:
                result = _analyze_features(features, bank, mode="free")
            rejected = {(a["lo"], a["hi"]) for a in result["alerts"]
                        if a["type"] == "poor_fit" and a["scope"] == "segment"}
            for s in result["segments"]:
                if s["status"] != "known":
                    continue
                if (s["lo"], s["hi"]) in rejected or s["hi"] - s["lo"] < 2:
                    s.update(status="uncertain", symbol=None, status_reason="poor_fit_or_short")
                elif targets is not None and s["symbol"] not in targets:
                    s.update(status="uncertain", symbol=None, status_reason="no_synthesis_target")
            # Confidence in a closure does not imply confidence in the
            # identity of its neighbors. Only accepted phones form pairs.
            for i, s in enumerate(result["segments"]):
                if "closure" in s:
                    s["closure"]["accepted_release"] = result["segments"][i + 1]["symbol"]
            runs, _ = build_genesis_events(result["segments"], bank["calibration"]["cost_q50"])
            segments = [{k: s[k] for k in fields if k in s} for s in result["segments"]]
            records.append(dict(file=str(file.resolve()), runs=runs))
            evidence.append(dict(index=index, acoustics=trace, segments=segments))
        except (ValueError, wave.Error, EOFError, OSError) as exc:
            evidence.append(dict(index=index, skipped=type(exc).__name__))
            print(f"Skipped #{index} ({type(exc).__name__}) {exc}", flush=True)
    (out / "evidence.json").write_text(json.dumps(evidence, indent=2))
    if args.analyze_only:
        if not records:
            parser.error("no valid audio, see evidence.json")
        print(f"Analyzed {len(records)} of {len(files)} files. No voice was fitted.")
        return
    if not any(r["runs"] for r in records):
        parser.error("no usable phones, see evidence.json")
    subprocess.run(["node", HERE / "fit.mjs", out], input=json.dumps(records),
                   text=True, check=True)


if __name__ == "__main__":
    main()
