"""Offline experimental Japanese phonetic reading from untranscribed WAVs."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile
import wave

from mimi_phones.bank import load_manifest, check_no_split_leakage
from mimi_phones.recognition import train, measure, recognize


def fit_references(refs, covariance=None):
    if refs:
        return train(load_manifest(refs), covariance=covariance or "full")
    with tempfile.TemporaryDirectory() as root:
        records = []
        for voice in ("standard", "lower"):
            js = Path(__file__).resolve().with_name("references.mjs")
            records.extend(json.loads(subprocess.check_output(["node", js, root, voice])))
        return train(records, covariance=covariance or "shared")


def recognize_folder(model, folder):
    files = sorted(p for p in folder.iterdir() if p.suffix.lower() == ".wav"
                   and not p.is_symlink() and p.is_file())
    if not files:
        raise ValueError("no regular WAV files")
    results = {}
    for file in files:
        features = measure(file)
        check_no_split_leakage({"provenance": model.provenance}, [{"resolved_wav_path": file}])
        results[file.name] = dict(wav_sha256=features["wav_sha256"], **recognize(model, features))
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="directory containing short mono PCM16 WAVs")
    parser.add_argument("output", type=Path, help="new private folder outside Git")
    parser.add_argument("--references", type=Path, help="independent timed reference manifest instead of Genesis examples")
    parser.add_argument("--covariance", choices=("full", "diagonal", "shared"),
                        help="defaults to full with timed references, shared with built-in examples")
    args = parser.parse_args()
    output = args.output.resolve()
    if output.exists() or any((p / ".git" / "HEAD").exists() or (p / ".git").is_file() for p in output.parents):
        parser.error("choose a new output directory outside Git")
    try:
        model = fit_references(args.references, args.covariance)
        result = recognize_folder(model, args.folder)
        report = dict(schema="mimi.readings.v1", hop_ms=10, inventory=model.labels,
                      covariance=model.covariance, acoustic_divisor=model.divisor,
                      reference_hashes=model.provenance["wav_sha256s"], files=result)
        text = json.dumps(report, allow_nan=False, ensure_ascii=False, indent=2)
        output.mkdir(mode=0o700, parents=True)
        (output / "readings.json").write_text(text + "\n", encoding="utf-8")
        for name, row in result.items():
            print(name, row["reading"] or "[" + row["status"] + "]", sep="\t")
    except (OSError, ValueError, KeyError, wave.Error, EOFError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
