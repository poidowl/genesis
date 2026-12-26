#!/usr/bin/env python3
"""Zero-venv, zero-pip, zero-network wrapper delegating directly to genesis.mjs."""

import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ENTRY = ROOT / "genesis.mjs"


def main(argv):
    node = shutil.which("node")
    if not node:
        print(
            "エラー: Node.js 20 以上が必要です。 / Error: Node.js 20+ is required.",
            file=sys.stderr,
        )
        return 1
    args = argv[1:] or ["help"]
    return subprocess.call([node, str(ENTRY), *args])


if __name__ == "__main__":
    sys.exit(main(sys.argv))
