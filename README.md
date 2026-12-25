# Genesis

**kawaii・読める・オープンソース**
Genesis は、声を「規則表」という読める数値の表にして、そこから声を出すしくみです。合成にニューラル推論は使いません。
Genesis turns a voice into a readable rule table and speaks from that table, with no neural inference at synthesis time.

## はじめての人へ / Quickstart

必要なもの / You need: Python 3.10 以上、Node.js 18 以上、インターネット。部品の pyworld はソースから組み立てるので、C/C++ コンパイラも要ります（macOS は `xcode-select --install`）。
（macOS なら `brew install python node` で入ります。Windows は WSL か Git Bash を使ってください。）

```sh
python3 quickstart.py fit
python3 quickstart.py say
```

1. `fit` は、あみたろの声素材工房の公式配布から、サンプル音声 35 文だけを取ってきて、規則表をつくります。初回は部品と音素モデル（約 122 MB）も入ります。
   `fit` downloads just 35 sample sentences from the official Amitaro distribution and builds the rule table. The first run also installs the Python packages and a phoneme model (about 122 MB).
2. `say` は、その規則表だけで「この声は録音からではなく規則表をもとに発声されています」としゃべります。音声は `out/genesis-quickstart.wav` に保存され、再生できる環境ならそのまま鳴ります。
   `say` speaks that sentence from the rule table alone, saves `out/genesis-quickstart.wav`, and plays it when a player is available.

ほかの言葉も、かなで試せます / You can try other words in kana: `python3 quickstart.py say こんにちは`

作業ファイルは `.venv/` と `~/.cache/genesis-quickstart/` に置かれます。消しても、また `fit` すれば作り直せます。
Working files go to `.venv/` and `~/.cache/genesis-quickstart/`. Deleting them is safe; `fit` recreates them.

## クレジット / Credits

- 学習データ：あみたろの声素材工房（https://amitaro.net/）
  この規則表と音声は、あみたろ本人が作ったものではありません。音声そのものはこのリポジトリに入れていません。実行したときに公式の配布元から取得します。
  The recordings are not included here; the command fetches them from the official source when you run it.
  利用条件 / Terms: https://amitaro.net/voice/voice_rule/
- 音素の候補出しに使うモデル / Phoneme model used only to propose phonemes during analysis:
  [mikasa0231/japanese-hubert-base-phoneme-ctc-v4-onnx](https://huggingface.co/mikasa0231/japanese-hubert-base-phoneme-ctc-v4-onnx)（Apache-2.0）
- Genesis と AKINA のエンジンは [TTS-LABO](https://github.com/poidowl/TTS-LABO)（MIT, poidowl）から持ってきました。
  The Genesis and AKINA engine comes from [TTS-LABO](https://github.com/poidowl/TTS-LABO) (MIT, poidowl).

コードは MIT License です / The code is under the MIT License. See [LICENSE](LICENSE).
