#!/bin/sh
set -eu
umask 077
kit=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
: "${1:?provide a new private work directory outside Git}"
: "${2:?provide a directory with JSUT BASIC5000_0001 to BASIC5000_0174 .wav and .lab files, plus transcript_utf8.txt}"
: "${3:?provide a prepared JVNV directory containing wavs, phones.json and references.json}"
: "${4:?provide the HuBERT ONNX model directory}"
source=$(realpath "$2")
jvnv=$(realpath "$3")
ctc=$(realpath "$4")
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 PYTHONDONTWRITEBYTECODE=1
export PYTHONPATH="$kit/../../mimi${PYTHONPATH:+:$PYTHONPATH}"
mkdir "$1"
cd "$1"
mkdir rival
ln -s "$jvnv" multi
python3 "$kit/scripts/split.py" "$source" .
cp "$source/transcript_utf8.txt" fresh/
python3 "$kit/scripts/controls.py" controls/wavs
python3 "$kit/scripts/trials.py"
for part in dev fresh confirm multi controls
do
  if [ "$part" != dev ]; then
      python3 "$kit/../../mimi/fit.py" "$part/wavs" "prev-$part" --analyze-only --references training/24.jsonl
  fi
  python3 "$kit/scripts/ctc.py" "$ctc" "$part/wavs" "$part-ctc.json"
  python3 "$kit/rival/transcribe.py" "$part/wavs" "rival/$part.json"
  python3 "$kit/rival/validate.py" "$part/wavs" "rival/$part.json"
done
python3 "$kit/scripts/score.py" > table.txt
python3 "$kit/scripts/gate.py" > gate.log
cat table.txt
for report in table.txt scores.csv text.csv gate.log
do
  diff -u "$kit/results/$report" "$report"
done
