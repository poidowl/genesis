#!/bin/sh
set -eu
umask 077
kit=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
: "${1:?pass the completed private work directory from run.sh}"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 PYTHONDONTWRITEBYTECODE=1
export PYTHONPATH="$kit/../../mimi${PYTHONPATH:+:$PYTHONPATH}"
cd "$1"
mkdir anthy
cd anthy
for f in anthy-common_0.4-3_all.deb libanthy1t64_0.4-3+b1_amd64.deb
do
    curl -fsSL "https://deb.debian.org/debian/pool/main/a/anthy/$f" -o "$f"
done
sha256sum --check "$kit/extra/anthy.sha256"
for f in *.deb; do dpkg-deb -x "$f" files; done
cd ..
export LD_LIBRARY_PATH="$PWD/anthy/files/usr/lib/x86_64-linux-gnu${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
python3 "$kit/scripts/textcheck.py" >textcheck.log
diff -u "$kit/results/conversion.csv" conversion.csv
cat textcheck.log
