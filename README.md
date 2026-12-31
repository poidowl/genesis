# Genesis · Voice Studio

Type a line in English or Japanese, hear it, then tap any word or kana to replay that part.
You can see how Genesis read the text, change a rule, and hear what changed.

**Start here** — Unzip the download, open [web/index.html](web/index.html) in your browser and press **Play**.
Everything runs locally. The file contains the voice settings and synthesizer. You can copy it on its own.

**はじめに** — ZIP を展開して [web/index.html](web/index.html) を開き、**再生** を押してください。
かなを押すと、その一拍だけを聴き直せます。右上で日本語と英語を切り替えられます。
入力した文はブラウザ内で音になります。インストールも通信も不要です。

## Try one change / 一つ変えてみる

- **English** — Play “I record a record.” Tap each “record”. The underline shows where the stress moved. Open **Change a rule**, try “The planet moves.” and switch vowel reduction off. Watch the second vowel in “planet” change from `AH0` to `EH0`.
- **日本語** — 例文から「問いかけ」を選び、まず再生。「発声の規則を変える」で「疑問文の語尾」を `4.8` から `-4` に変えて、もう一度再生します。「規則を戻す」で戻せます。

## Save speech from the command line

With **Node.js 20+**, run these commands from the extracted folder. No package installation is needed.

```sh
node genesis.mjs say --lang en "I record a record." --out english.wav --no-play
node genesis.mjs say --lang ja "こんにちは、じぇねしすです！" --out japanese.wav --no-play
```

The browser and `say` use the same speech code. Both export 48 kHz, 16-bit mono WAV.
The browser starts in Japanese for a Japanese locale and in English otherwise.
The command line keeps Japanese as its default for existing scripts.

| I want to… | Start here |
| --- | --- |
| Keep one voice across languages | Choose a voice in the studio, or add `--voice mellow` to both commands. Run `node genesis.mjs voices` for names. |
| Blend two voices | Open **Mix two voices** or use `--voice "hidamari:70+mellow:30"`. Reuse a downloaded voice with `--voice genesis.vessel.json`. |
| See the decisions behind a line | Open **See the reading and rules** or add `--trace --json` to `say`. |
| Check English spelling without audio | Run `node genesis.mjs g2p --trace "The planet moves."`. |
| Work with a local Japanese recording | Use `fit` with material you have permission to use. See the [Japanese guide](concepts/genesis/quickstart/README.md). |

## How it works / 音になるまで

**Text → pronunciation and timing → voice settings → FS01 frames → Sparkless → WAV**

Japanese uses a kana reader and a table derived from 96 synthetic sentences. English uses
[233 independently written entries and spelling rules](concepts/genesis/english/README.md).
Each language plans its own sounds and timing. [Both send frames to the same renderer](concepts/genesis/quickstart/speech.mjs).
No human recordings, downloaded dictionaries or neural weights are bundled.

- **English is experimental.** Guesses are marked in the studio. Use `--strict` to reject guesses, or supply an ARPAbet file with `--dictionary`. A correct spelling trace alone cannot establish intelligibility.
- **日本語はかな入力が確実です。** 読める漢字には限りがあります。日本語の規則のうち、長さや音のつながりに関する4項目は計算結果の確認用です。現在の音には反映されません。

## 日本語 WAV から声を作る（実験版）

[オフラインの MIMI 取込手順](mimi/README.md) に沿って、本人が許諾した日本語 WAV から編集可能な規則表を作れます。抽出には Python 3.10+、NumPy、SciPy が必要です。読み上げには `say --lang ja --voicelaws` を使います。英語では日本語用の規則表は使えません。

## For developers

`npm test` also exercises MIMI from a fresh pack when Python 3.10+, NumPy and SciPy are available. Otherwise that test reports a skip. Run `node mimi/check.mjs` to require the importer check.

```sh
npm test
node tools/build-studio.mjs --check
node genesis.mjs pack ../Genesis-copy
```

`pack` needs a new or empty directory. It copies a fixed list of files, leaving local recordings and outputs behind.
The CLI and Studio use one FS01/132 packet writer. Presets now live in `presets/` at the project root.
If you passed `concepts/genesis/quickstart/presets/` explicitly, use `presets/` instead.
For the historical DM02 and FS01/52 comparison tools (`operators/index.mjs` and `operators/cli.mjs`), use a full Git clone.
The standalone pack and Git archive omit those tools.

After editing the [studio source](concepts/genesis/quickstart/web/studio.mjs) or speech code, run `npm run studio` to rebuild the offline file.
The [advanced guide](concepts/genesis/quickstart/README.md) covers voice adaptation, rule discovery, GVOX and the optional Blood tools.

[Separate hosted demo](https://poidowl.github.io/genesis/demo/) · [TTS-LABO research](https://github.com/poidowl/TTS-LABO) · [MIT license](LICENSE) · poidowl
