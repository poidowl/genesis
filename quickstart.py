#!/usr/bin/env python3
"""Genesis quickstart.

  python3 quickstart.py fit   download the sample voice and build the rule table
  python3 quickstart.py say   speak 「この声は録音からではなく規則表をもとに発声されています」
  python3 quickstart.py say こんにちは   (optional) speak other kana

Working files live outside the checkout, in ~/.cache/genesis-quickstart
(override with GENESIS_HOME).
"""

import hashlib
import io
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request
import wave
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ENGINE = ROOT / "concepts" / "genesis" / "algebra" / "run.py"
VENV = ROOT / ".venv"
HOME = Path(os.environ.get("GENESIS_HOME") or (Path.home() / ".cache" / "genesis-quickstart"))

CORPUS_URL = "https://amitaro.net/download/corpus/ITAcorpus_amitaro_punsuka_1.0.zip"

CTC_BASE = (
    "https://huggingface.co/mikasa0231/japanese-hubert-base-phoneme-ctc-v4-onnx/"
    "resolve/1d6391f253afc3cb43c1acf527f3018bd8d01419/"
)
CTC_FILES = {
    "phoneme_ctc.onnx": "bd1e2e2459528f1c33be0e8fef98754334dbbad9c4403322667e2feca3b8c177",
    "vocab.json": "79aee312b56ec71c4b6a040be0ea5b80750b042445238336674fe931b15e420e",
}

CREDIT = "学習データ：あみたろの声素材工房（https://amitaro.net/）"
NOT_OFFICIAL = "この規則表と音声は、あみたろ本人が作ったものではありません。"

SENTENCE_KANA = "このこえは、ろくおんからではなく、きそくひょうをもとに、はっせいされています"
SENTENCE = "この声は録音からではなく規則表をもとに発声されています"

# 35 emotion sentences of the ITA corpus, read by あみたろ (ぷんすか style), 48 kHz.
# Emotion sentences 002-009 and 011-035, plus 036 and 062, which contain ひょ.
MEMBERS = json.loads("[\"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/シュヴァイツァーは見習うべき人間です。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/デーヴィスさんはとても疲れているように見える。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/スティーヴはジェーンから手紙をもらった。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/彼女はモーツァルトやベートーヴェンといった、古典派の作曲家が好き.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/ストラットフォード・オン・エイヴォンは、シェイクスピアの生まれたところですが、毎年多くの観光客が訪れます。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/彼はピューマを慣らすのに、大いに骨を折った。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/彼が解雇されるとは妙な話だ。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/クリスはヴァンパイア・ナイトを倒した。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/イタリア旅行で彼は、いくつか景勝の地として有名な都市、例えば、ナポリやフィレンツェを訪れた。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/ゼロという概念は、ヒンドゥー文化に由来している。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/そのいたずら娘は何食わぬ顔をした。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/スミスさん、ピエール・デュボワをご紹介しますわ。私の親友なの。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/どーすんの、このお店。完ッ全に閑古鳥が鳴いちゃってるじゃない。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/頂上に着くと皆でヤッホーと叫んだ。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/あっベルが鳴ってる。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/彼女は彼にぴょこんとおじぎをした。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/男子生徒のめいめいが、帽子に学校のバッジをつけています。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/ヒューズが飛んだ。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/私はポピュラー音楽を聞きたい。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/猫はにゃーにゃーと鳴く。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/私の一番上の兄が父の名代としてその会合に出席した。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/彼は首相にインタビューした。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/その会社の急速な成長は、その独特な戦略によるものだった。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/私はいつもミネラルウォーターを持ち歩いています。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/彼女はハンドバッグを開けて家の鍵を探してみたが、見つからなかった。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/彼女はスタッフをまとめていけると思いますか？.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/牛乳はあなたの体に良いだろう、毎日飲んだほうがいい。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/あなたは流感になりかけているか、もっと重い病気かもしれません。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/彼女はその事件を、生き生きとした筆致で描写した。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/彼は自らの生涯を、インドでの病人の治療に捧げるつもりだ。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/奇妙な男で、彼は人から話し掛けられないと口をきかない。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/我々はその山脈で土着のガイドを雇った。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/彼女は息子に家で行儀よくするように言った。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/彼はライフルを拾い上げ、それで標的をねらった。.wav\", \"ITAcorpus_amitaro_punsuka_1.0/48k/emotion/彼女の魅力は言葉では表現できない、とその芸術家は叫んだ。.wav\"]")

DEPS = ["numpy", "scipy", "pyworld", "onnxruntime", "setuptools<81"]


def say_line(ja, en=""):
    print(ja + (("  / " + en) if en else ""), flush=True)


def die(ja, en=""):
    say_line("エラー: " + ja, ("Error: " + en) if en else "")
    sys.exit(1)


def venv_python():
    if os.name == "nt":
        return VENV / "Scripts" / "python.exe"
    return VENV / "bin" / "python"


def ensure_venv():
    py = venv_python()
    probe = "import numpy, scipy, pyworld, onnxruntime"
    if py.exists():
        if subprocess.run([str(py), "-c", probe], capture_output=True).returncode == 0:
            return py
    if sys.version_info < (3, 10):
        die("Python 3.10 以上が必要です。", "Python 3.10 or newer is required.")
    say_line(
        "Python の部品を用意しています（初回のみ、1〜3分ほど）…",
        "Preparing Python packages (first run only, about 1-3 min)…",
    )
    if not py.exists():
        r = subprocess.run([sys.executable, "-m", "venv", str(VENV)])
        if r.returncode != 0:
            die(
                "仮想環境をつくれませんでした。python3-venv を入れてください。",
                "Could not create a virtual environment. Install python3-venv.",
            )
    r = subprocess.run(
        [str(py), "-m", "pip", "install", "--quiet", "--disable-pip-version-check", *DEPS]
    )
    if r.returncode != 0 or subprocess.run([str(py), "-c", probe], capture_output=True).returncode:
        die(
            "部品のインストールに失敗しました。ネット接続を確かめて、もう一度お試しください。",
            "Package install failed. Check your network and try again.",
        )
    return py


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def download(url, dest, label):
    tmp = dest.with_suffix(dest.suffix + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": "genesis-quickstart"})
    with urllib.request.urlopen(req, timeout=120) as r, open(tmp, "wb") as f:
        total = int(r.headers.get("Content-Length") or 0)
        done = 0
        last = -1
        while True:
            chunk = r.read(1 << 18)
            if not chunk:
                break
            f.write(chunk)
            done += len(chunk)
            if total:
                pct = done * 100 // total
                if pct // 10 != last:
                    last = pct // 10
                    print(f"  {label}: {pct}%", flush=True)
    tmp.replace(dest)


class HttpRangeFile(io.RawIOBase):
    """Read-only, seekable view of a remote file using HTTP Range requests."""

    def __init__(self, url):
        self.url = url
        self.pos = 0
        self.fetched = 0
        req = urllib.request.Request(
            url, method="HEAD", headers={"User-Agent": "genesis-quickstart"}
        )
        with urllib.request.urlopen(req, timeout=60) as r:
            self.size = int(r.headers["Content-Length"])
            if "bytes" not in (r.headers.get("Accept-Ranges") or ""):
                raise OSError("server does not support ranges")

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, offset, whence=0):
        if whence == 0:
            self.pos = offset
        elif whence == 1:
            self.pos += offset
        else:
            self.pos = self.size + offset
        return self.pos

    def readinto(self, b):
        if self.pos >= self.size or len(b) == 0:
            return 0
        end = min(self.size, self.pos + len(b)) - 1
        req = urllib.request.Request(
            self.url,
            headers={"Range": f"bytes={self.pos}-{end}", "User-Agent": "genesis-quickstart"},
        )
        with urllib.request.urlopen(req, timeout=120) as r:
            if r.status != 206:
                raise OSError("range request not honoured")
            data = r.read()
        b[: len(data)] = data
        self.pos += len(data)
        self.fetched += len(data)
        return len(data)


def fetch_clips(clip_dir):
    clip_dir.mkdir(parents=True, exist_ok=True)
    paths = [clip_dir / f"{i:02d}.wav" for i in range(len(MEMBERS))]
    if all(p.exists() and p.stat().st_size > 44 for p in paths):
        say_line("サンプル音声は取得済みです。", "Sample voice already downloaded.")
        return paths
    say_line(
        "あみたろの声素材工房から、サンプル音声 35 文を取ってきます…",
        "Downloading 35 sample sentences from Amitaro's Voice Material Studio…",
    )
    try:
        remote = HttpRangeFile(CORPUS_URL)
        zf = zipfile.ZipFile(io.BufferedReader(remote, buffer_size=1 << 20))
        for i, (member, dest) in enumerate(zip(MEMBERS, paths), 1):
            dest.write_bytes(zf.read(member))
            if i % 5 == 0 or i == len(paths):
                print(f"  {i}/{len(paths)}", flush=True)
        say_line(
            f"  受け取った量: {remote.fetched / 1e6:.1f} MB（配布 zip 227 MB のうち必要な部分だけ）",
            f"  transferred {remote.fetched / 1e6:.1f} MB (only the needed part of the 227 MB zip)",
        )
    except Exception as e:
        say_line(
            f"  部分取得ができなかったので、全部をダウンロードします（{e}）",
            "  Partial download unavailable; downloading the full archive",
        )
        for p in paths:
            p.unlink(missing_ok=True)
        full = HOME / "corpus.zip"
        download(CORPUS_URL, full, "corpus")
        with zipfile.ZipFile(full) as zf:
            for member, dest in zip(MEMBERS, paths):
                dest.write_bytes(zf.read(member))
        full.unlink()
    return paths


def fetch_ctc(ctc_dir):
    ctc_dir.mkdir(parents=True, exist_ok=True)
    for name, want in CTC_FILES.items():
        dest = ctc_dir / name
        if dest.exists() and sha256(dest) == want:
            continue
        say_line(
            f"録音の音素を聞き分けるモデル {name} を取ってきます…",
            f"Downloading the phoneme recognition model {name}…",
        )
        download(CTC_BASE + name, dest, name)
        if sha256(dest) != want:
            dest.unlink()
            die(
                f"{name} の中身が想定と違いました。もう一度お試しください。",
                f"{name} did not match its checksum. Please try again.",
            )


def read_pcm(path):
    with wave.open(str(path)) as w:
        if (w.getnchannels(), w.getsampwidth(), w.getframerate()) != (1, 2, 48000):
            die(f"想定外の音声形式です: {path}", f"Unexpected audio format: {path}")
        return w.readframes(w.getnframes())


def build_recording(paths, out):
    """Join clips with 0.4 s silences; the tail after the training end is unused."""
    chunks = []
    n = 0

    def add(b):
        nonlocal n
        chunks.append(b)
        n += len(b) // 2

    def gap():
        pad = (480 - n % 480) % 480
        add(bytes(2 * (19200 + pad)))

    gap()
    for p in paths:
        add(read_pcm(p))
        gap()
    until = n / 48000
    gap()
    add(read_pcm(paths[-1]))
    gap()
    with wave.open(str(out), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(48000)
        w.writeframes(b"".join(chunks))
    return until, until + 0.4


def credit():
    print()
    print(CREDIT)
    print(NOT_OFFICIAL)


def cmd_fit():
    t0 = time.time()
    if shutil.which("node") is None:
        die(
            "Node.js が見つかりません。https://nodejs.org/ から入れてください。",
            "Node.js not found. Install it from https://nodejs.org/.",
        )
    HOME.mkdir(parents=True, exist_ok=True)
    say_line(
        "Genesis クイックスタート：サンプルの声から規則表をつくります。",
        "Genesis quickstart: building a rule table from a sample voice.",
    )
    py = ensure_venv()
    clips = fetch_clips(HOME / "clips")
    fetch_ctc(HOME / "ctc")
    rec = HOME / "sample.wav"
    until, holdout = build_recording(clips, rec)
    study = HOME / f"study-{int(time.time())}"
    say_line("規則表を学習しています（1分ほど）…", "Fitting the rule table (about a minute)…")
    r = subprocess.run(
        [
            str(py), "-B", str(ENGINE), "fit", str(rec), str(study),
            "--model", str(HOME / "ctc"),
            "--until", f"{until:.2f}", "--holdout", f"{holdout:.2f}",
        ],
        capture_output=True,
        text=True,
    )
    if r.returncode != 0:
        sys.stderr.write(r.stdout + r.stderr)
        die("規則表づくりに失敗しました。", "Fitting failed.")
    laws = HOME / "voice.laws.json"
    shutil.copyfile(study / "voice.laws.json", laws)
    shutil.rmtree(study, ignore_errors=True)
    say_line(f"できました。規則表: {laws}", f"Done. Rule table: {laws}")
    say_line("この規則表は、録音の波形ではなく、読める数値の表です。",
             "The rule table holds readable numbers, not recorded audio.")
    say_line(f"かかった時間: {time.time() - t0:.0f} 秒", f"Elapsed: {time.time() - t0:.0f} s")
    say_line("つぎは: python3 quickstart.py say", "Next: python3 quickstart.py say")
    credit()


def play(path):
    candidates = []
    if sys.platform == "darwin":
        candidates.append(["afplay", str(path)])
    for exe, args in (
        ("ffplay", ["-nodisp", "-autoexit", "-loglevel", "error"]),
        ("aplay", ["-q"]),
        ("paplay", []),
    ):
        candidates.append([exe, *args, str(path)])
    for cmd in candidates:
        if shutil.which(cmd[0]):
            subprocess.run(cmd)
            return True
    return False


def cmd_say(words=None):
    laws = HOME / "voice.laws.json"
    if not laws.exists():
        die(
            "規則表がまだありません。先に python3 quickstart.py fit を実行してください。",
            "No rule table yet. Run python3 quickstart.py fit first.",
        )
    if shutil.which("node") is None:
        die(
            "Node.js が見つかりません。https://nodejs.org/ から入れてください。",
            "Node.js not found. Install it from https://nodejs.org/.",
        )
    py = ensure_venv()
    reading = words or SENTENCE_KANA
    take = HOME / f"take-{int(time.time() * 1000)}"
    r = subprocess.run(
        [str(py), "-B", str(ENGINE), "say", str(laws), reading, str(take), "--direction", "auto"],
        capture_output=True,
        text=True,
    )
    if r.returncode != 0:
        sys.stderr.write(r.stdout + r.stderr)
        die("発声に失敗しました。かなで入力してください。", "Synthesis failed. Use kana.")
    out_dir = ROOT / "out"
    out_dir.mkdir(exist_ok=True)
    dest = out_dir / ("genesis-quickstart.wav" if not words else "genesis-custom.wav")
    shutil.copyfile(take / "genesis.wav", dest)
    shutil.rmtree(take, ignore_errors=True)
    say_line("この声は録音からではなく規則表をもとに発声されています。" if not words else words)
    say_line(f"保存しました: {dest}", f"Saved: {dest}")
    if not play(dest):
        say_line(
            "再生できるプレイヤーが見つからないので、ファイルを開いて聴いてください。",
            "No audio player found; open the file to listen.",
        )
    credit()


def main(argv):
    if len(argv) < 2 or argv[1] not in ("fit", "say"):
        print(__doc__)
        return 2
    if argv[1] == "fit":
        cmd_fit()
    else:
        cmd_say(" ".join(argv[2:]) if len(argv) > 2 else None)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
