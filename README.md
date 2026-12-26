# Genesis

**kawaii・読める・録音ゼロ・そのまま鳴るオープンソース**

ダウンロードして **1 コマンド打つだけ**で、その場で自然な声が鳴ります。
**HuBERT も、PyWORLD も、C++ コンパイラも、外部音声ダウンロードも、`.venv` も不要です。**

Run **one command** after cloning and Genesis speaks immediately — **no HuBERT, no PyWORLD, no C++ compiler, no third-party voice downloads, and no `.venv`.**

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
| **体（変換）/ Algebra** | `concepts/genesis/operators/` | Pure JS | 真空 `Ω₀` → 7 ノット VOT・調音結合・`FS01/132` / `AKINA DM02` |
| **器（個性）/ Vessel** | `presets/hidamari.vessel.json` | ~600 B | 30 自由度＋1 ゲージの幾何リー群（録音 0 B） |
| **知（規則）/ LawBook** | `presets/default.lawbook.json` | ~2 KB | 零 `eval` 記号 AST の韻律・呼吸・調音ルール（参照表 0 B） |
| **耳（反証）/ Ear** | `src/mimi_audit.mjs`, `src/cross_band_link.mjs` | Pure JS | ニューラル推論ゼロの破綻・チート監査 |

すべて `auditLawBook` と `auditVesselPrivacy` で自動監査されており、録音波形や音素ビン参照表は 1 バイトも含みません。

## いろいろな使い方 / Commands

```sh
# 好きな言葉をかなで発声・声の測地線ブレンド・因果発火トレース表示
node genesis.mjs say "こんにちは、じぇねしすです！" --voice hidamari:0.65+suzume_bright:0.35 --trace

# 内蔵 0 KB 話者プリセット一覧
node genesis.mjs voices

# 8 バイト譜面 AKINA DM02 で描画
node genesis.mjs say --renderer dm02 --out out/genesis-dm02.wav

# 手元のローカル WAV から HuBERT/PyWORLD なしで器と規則を抽出
node genesis.mjs fit /path/to/my-voice.wav --kana "さくらがさく" --name my_voice

# 録音ゼロの耳モードで 0 規則から法則を自己発見
node genesis.mjs discover --mode ear --rounds 4 --out out/discovered.lawbook.json

# 配布ファイルのプライバシー／反オウム監査
node genesis.mjs inspect presets/default.lawbook.json
node genesis.mjs inspect presets/hidamari.vessel.json

# テスト実行
npm test
```

オフライン単一 HTML スタジオは `web/index.html` をブラウザで開くだけで動きます（CDN 不要・WebAudio 48 kHz）。

## クレジット・ライセンス / Credits & License

- エンジン元 / Upstream: [TTS-LABO](https://github.com/poidowl/TTS-LABO)（MIT, poidowl）
- 録音素材・学習済みニューラルモデルへの依存なし / Zero bundled recordings or neural model weights.
- MIT License — see [LICENSE](LICENSE).
