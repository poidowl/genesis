"""Offline Japanese WAV importer. Never read transcripts or write to the source tree."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile
import wave

from mimi_phones.audit_rules import build_genesis_events
from mimi_phones.bank import train_bank
from mimi_phones.search import analyze_utterance

HERE = Path(__file__).resolve().parent


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="one consenting speaker, mono PCM16")
    parser.add_argument("output", type=Path, help="new private directory outside Git")
    args = parser.parse_args()
    files = sorted(p for p in args.folder.iterdir()
                   if p.is_file() and not p.is_symlink() and p.suffix.lower() == ".wav")
    if not files:
        parser.error("no WAV files")
    out = args.output.resolve()
    if any((p / ".git" / "HEAD").exists() or (p / ".git").is_file() for p in out.parents):
        parser.error("choose an output outside Git")
    out.mkdir(mode=0o700, parents=True)
    with tempfile.TemporaryDirectory() as tmp:
        refs = json.loads(subprocess.check_output(["node", HERE / "references.mjs", tmp]))
        bank = train_bank(refs)

    records, evidence = [], []
    for index, file in enumerate(files):
        try:
            with wave.open(str(file)) as wav:
                if not 0.1 <= wav.getnframes() / wav.getframerate() <= 30:
                    raise ValueError("expected 0.1–30 seconds")
            result = analyze_utterance(str(file), bank, mode="free")
            rejected = {(a["lo"], a["hi"]) for a in result["alerts"]
                        if a["type"] == "poor_fit" and a["scope"] == "segment"}
            for s in result["segments"]:
                if s["status"] != "known":
                    continue
                if (s["lo"], s["hi"]) in rejected or s["hi"] - s["lo"] < 2:
                    s.update(status="uncertain", symbol=None, status_reason="poor_fit_or_short")
            runs, _ = build_genesis_events(result["segments"], bank["calibration"]["cost_q50"])
            segments = [{k: s.get(k) for k in ("lo", "hi", "status", "symbol",
                                                "top_candidate", "status_reason")}
                        for s in result["segments"]]
            records.append(dict(file=str(file.resolve()), runs=runs))
            evidence.append(dict(index=index, segments=segments))
        except (ValueError, wave.Error, EOFError, OSError) as exc:
            evidence.append(dict(index=index, skipped=type(exc).__name__))
            print(f"Skipped #{index} ({type(exc).__name__}) {exc}", flush=True)
    (out / "evidence.json").write_text(json.dumps(evidence, indent=2))
    if not any(r["runs"] for r in records):
        parser.error("no usable phones, see evidence.json")
    subprocess.run(["node", HERE / "fit.mjs", out], input=json.dumps(records),
                   text=True, check=True)


if __name__ == "__main__":
    main()
