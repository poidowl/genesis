# Genesis

**読める・人間録音ゼロ・WASM ゼロ・524 秒合成蒸留 × 純 JS `FS01 + Sparkless v2`**

ダウンロードして **1 コマンド打つだけ**で、純合成 96 文（**524.25 秒・人間録音 0 秒**）から蒸留した本物の `{ U, A, P }` 規則表が、純 JS の **`FS01 (132 B/10ms) + Sparkless v2`**（既定ボイス **`orphan`**・48 kHz）で即座に鳴ります。
**必要なのは Node.js 20 以上だけ（`npm install` すら不要）。** WASM も、HuBERT も、PyWORLD も、C++ コンパイラも、外部音声ダウンロードも、`.venv` も一切いりません。

**Requires only Node.js 20+ (zero `npm install`).** Run one command after cloning and Genesis speaks immediately through pure-JS **`FS01 + Sparkless v2`** backed by **524.25 s (96 sentences, 0 s human recordings)** of distilled `{ U, A, P }` laws (**`orphan`**, 48 kHz).

```sh
git clone https://github.com/poidowl/genesis && cd genesis && node genesis.mjs say
```

（従来の Python コマンド名でも、仮想環境・通信ゼロのまま即座に動きます / The Python wrapper also works instantly with zero venv or network:）

```sh
python3 quickstart.py say
```

## なぜ配れて、しかも `Sparkless` が本気で鳴るのか

| 層 / Layer | 配布物 / Shipped File | サイズ / Size | 中身 / Contents |
| --- | --- | --- | --- |
| **音素則（フル放電蒸留）** | `presets/orphan.voicelaws.json` | 385 KB (gzip ~72 KB) | 96 文・**524.25 秒の純合成音声**から蒸留した 40 音素 × 7 位相 × 129 ビン `{ U, A, P }` 規則表（人間録音 **0 秒**） |
| **声（描画）/ Engine** | `concepts/genesis/quickstart/fs01_vocalizer.mjs` + `phonology.mjs` + `on_air/sparkless.cjs` | Pure JS | **唯一の発声経路 `FS01 (132 B/10ms) + Sparkless v2`**（36帯域シルク息・母音追従位相＋黄金角分散・破裂音VOT保護・連続無声化ガード＆アスピレーション橋渡し・`MIMI SOLO = 0`・`SOBER_CRISP 100%`・`Link 0.83`・`Air-Caress 90%`・WASM 0 B） |
| **器（個性）/ Vessel** | `presets/orphan.vessel.json` ほか内蔵 7 器 | ~670 B | 30 自由度＋1 ゲージの幾何リー群（相対モーフィング対応・人間録音 0 B） |
| **知（規則）/ LawBook** | `presets/default.lawbook.json` | ~2.5 KB | 零 `eval` 記号 AST の韻律・呼吸・調音ルール |
| **耳（反証）/ Ear** | `src/mimi_audit.mjs`, `src/cross_band_link.mjs` | Pure JS | ニューラル推論ゼロの破綻・チート監査 |

## いろいろな使い方 / Commands

```sh
# 好きな言葉をかな（または定番漢字）・アクセント核マーカー（' / ’ / ꜜ）付きで発声・ブレンド・因果トレース
node genesis.mjs say "あ'めがふって、き'くのはながさきました。" --voice orphan:0.6+yorukaze:0.4 --trace

# 内蔵 0 KB 話者プリセット一覧（orphan / hidamari_quickstart / akina_mc / yorukaze / haku_baritone / suzume_bright / neutral）
node genesis.mjs voices

# 手元のローカル WAV（1 本でも複数本・ディレクトリでも可）から HuBERT/PyWORLD なしで { U, A, P } 規則表・器・韻律法則を抽出
node genesis.mjs fit /path/to/my-voice.wav --kana "さくらがさく" --name my_voice

# 追加 WAV を食わせて既存の器と { U, A, P } 規則表をベイズ段階更新（生波形 0 B）
node genesis.mjs fit /path/to/more-wavs/ --base out/custom.vessel.json --name my_voice

# 適応済みボイスで発声（--voicelaws 指定時は anchorVessel を自動適用）
node genesis.mjs say "あたらしいこえお、きいてね。" --voicelaws out/custom.voicelaws.json --laws out/custom.lawbook.json

# 録音ゼロの耳モードで 0 規則から法則を自己発見
node genesis.mjs discover --mode ear --rounds 4 --out out/discovered.lawbook.json

# 配布ファイル・適応済みファイルの監査（人間録音 0 秒 / 生波形 0 B を確認）
node genesis.mjs inspect presets/orphan.voicelaws.json
node genesis.mjs inspect presets/orphan.vessel.json
node genesis.mjs inspect presets/default.lawbook.json

# テスト実行
npm test
```

オフライン単一 HTML スタジオは `web/index.html` をブラウザで開くだけで動きます（CDN 不要・WebAudio 48 kHz）。

## クレジット・ライセンス / Credits & License

- エンジン元 / Upstream: [TTS-LABO](https://github.com/poidowl/TTS-LABO)（MIT, poidowl）
- 人間録音素材・WASM バイナリ・学習済みニューラルモデルへの依存なし / Zero bundled human recordings, WASM binaries, or neural model weights.
- MIT License — see [LICENSE](LICENSE).
