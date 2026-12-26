# Genesis

**読める・録音ゼロ・WASM ゼロ・純 JS `FS01 + Sparkless` でそのまま鳴るオープンソース**

ダウンロードして **1 コマンド打つだけ**で、純 JS の `FS01 (132 B/10ms) + Sparkless v2` が既定ボイス **`orphan`**（48 kHz）で即座に鳴ります。
**WASM も、HuBERT も、PyWORLD も、C++ コンパイラも、外部音声ダウンロードも、`.venv` も不要です。**

Run **one command** after cloning and Genesis speaks immediately through pure-JS **`FS01 + Sparkless v2`** (**`orphan`**, 48 kHz) — **no WASM, no HuBERT, no PyWORLD, no C++ compiler, no third-party voice downloads, and no `.venv`.**

```sh
node genesis.mjs say
```

（従来の Python コマンド名でも、仮想環境・通信ゼロのまま即座に動きます / The Python wrapper also works instantly with zero venv or network:）

```sh
python3 quickstart.py say
```

## なぜ配れて、すぐ鳴るのか / Why It Is Distributable & Speaks Immediately

| 層 / Layer | 配布物 / Shipped File | サイズ / Size | 中身 / Contents |
| --- | --- | --- | --- |
| **声（描画）/ Engine** | `concepts/genesis/quickstart/fs01_vocalizer.mjs` + `on_air/sparkless.cjs` | Pure JS | **唯一の発声経路 `FS01 (132 B/10ms) + Sparkless v2`**（黄金角位相分散・非線形 F1/F2 スマイル・反ホンク・`MIMI SOLO = 0`・WASM 0 B） |
| **体（変換）/ Algebra** | `concepts/genesis/operators/` | Pure JS | 真空 `Ω₀` → 7 ノット VOT・調音結合 |
| **器（個性）/ Vessel** | `presets/orphan.vessel.json` ほか内蔵 7 器 | ~760 B | 30 自由度＋1 ゲージの幾何リー群（録音 0 B） |
| **知（規則）/ LawBook** | `presets/default.lawbook.json` | ~2.5 KB | 零 `eval` 記号 AST の韻律・呼吸・調音ルール（参照表 0 B） |
| **耳（反証）/ Ear** | `src/mimi_audit.mjs`, `src/cross_band_link.mjs` | Pure JS | ニューラル推論ゼロの破綻・チート監査 |

すべて `auditLawBook` と `auditVesselPrivacy` で自動監査されており、録音波形・WASM バイナリ・音素ビン参照表は 1 バイトも含みません。

## いろいろな使い方 / Commands

```sh
# 好きな言葉をかなで発声・声の測地線ブレンド・因果発火トレース表示
node genesis.mjs say "こんにちは、じぇねしすです！" --voice orphan:0.65+yorukaze:0.35 --trace

# 内蔵 0 KB 話者プリセット一覧（orphan / hidamari_quickstart / akina_mc / yorukaze / haku_baritone / suzume_bright / neutral）
node genesis.mjs voices

# 手元のローカル WAV（1 本でも複数本・ディレクトリでも可）から HuBERT/PyWORLD なしで器と規則を抽出
node genesis.mjs fit /path/to/my-voice.wav --kana "さくらがさく" --name my_voice

# 追加 WAV を食わせて既存の器を測地線上で段階的に洗練
node genesis.mjs fit /path/to/more-wavs/ --base out/custom.vessel.json --name my_voice

# 録音ゼロの耳モードで 0 規則から法則を自己発見
node genesis.mjs discover --mode ear --rounds 4 --out out/discovered.lawbook.json

# 配布ファイルのプライバシー／反オウム監査
node genesis.mjs inspect presets/orphan.vessel.json
node genesis.mjs inspect presets/default.lawbook.json

# テスト実行
npm test
```

オフライン単一 HTML スタジオは `web/index.html` をブラウザで開くだけで動きます（CDN 不要・WebAudio 48 kHz）。

## クレジット・ライセンス / Credits & License

- エンジン元 / Upstream: [TTS-LABO](https://github.com/poidowl/TTS-LABO)（MIT, poidowl）
- 録音素材・WASM バイナリ・学習済みニューラルモデルへの依存なし / Zero bundled recordings, WASM binaries, or neural model weights.
- MIT License — see [LICENSE](LICENSE).
