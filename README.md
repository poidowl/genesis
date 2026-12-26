# Genesis

**二段構え（Bloody Genesis）: 読める純 JS フロントドア × 2,933 B 単一 QR 声ゲノム `GVOX` × `GBC` バイトコード VM × ネイティブ `Blood v0.0.23` エンジン＆形式検証**

ダウンロードして **1 コマンド打つだけ**で、純合成 96 文（**524.25 秒・人間録音 0 秒**）の倍音/息 2 系統分離から蒸留した本物の `{ U, A, P }` 規則表が、純 JS の **`FS01 (132 B/10ms) + Sparkless v2`**（既定ボイス **`orphan`**・48 kHz）で即座に鳴ります。
**必要なのは Node.js 20 以上だけ（`npm install` すら不要）。** WASM も、HuBERT も、PyWORLD も、C++ コンパイラも、外部音声ダウンロードも、`.venv` も一切いりません。`Blood v0.0.23` がある場合のみ、同じソースツリーからゼロ GC ネイティブエンジン＆形式モデル検査器 `bgenesis` が解放されます。

**Requires only Node.js 20+ (zero `npm install`).** Two-Tier architecture: Tier 1 runs pure-JS **`FS01 + Sparkless v2`** backed by **524.25 s (0 s human recordings)** of readable `{ U, A, P }` laws (**`orphan`**, 48 kHz). Tier 2 adds a **2,933 B single-QR voice genome (`GVOX v1`)**, **32-bit register bytecode forge (`GBC v1`)**, and an optional native **`Blood v0.0.23`** engine with `@budget(max_heap_allocs: 0)` DSP kernels and exhaustive finite-state/Tarjan model checking.

```sh
git clone https://github.com/poidowl/genesis && cd genesis && node genesis.mjs say
```

（従来の Python コマンド名でも、仮想環境・通信ゼロのまま即座に動きます / The Python wrapper also works instantly with zero venv or network:）

```sh
python3 quickstart.py say
```

## 二段構えの構成 / Two-Tier Architecture

| 段 / Tier | 層 / Layer | 配布物 / Shipped File | サイズ / Size | 中身 / Contents |
| --- | --- | --- | --- | --- |
| **Tier 1（読める玄関）** | 音素則・声・器・知 | `presets/orphan.voicelaws.json`, `fs01_vocalizer.mjs`, `presets/default.lawbook.json` | Pure JS / ~396 KB | **Node.js 20+ のみで即発声**。524.25 秒純合成蒸留 `{ U, A, P }` × 30 自由度リー群 `VesselOp` × 零 `eval` 記号 `LawBook` × `FS01 (132 B/10ms) + Sparkless v2`（WASM 0 B） |
| **Tier 2（極限凝縮）** | 単一 QR 声 DNA `GVOX v1` | `presets/orphan.gvox.txt`, `gvox.mjs` | **2,933 B** (<= 2,953 B) | 396 KB の `orphan` 音素則＋器を **標準 QR コード 1 枚（Version-40-L）** に圧縮（135 分の 1・母音ゼロ 64 文字呪文・固有基底×リー群交配対応） |
| **Tier 2（進化計算）** | バイトコード VM `GBC v1` | `concepts/genesis/discovery/bytecode.mjs` | Pure JS | 32 bit 固定長レジスタ命令 VM（非線形飽和・1 ステップ履歴保持）上で直接進化探索し、監査済み `genesis.lawbook.v1` JSON へ決定論的逆コンパイル |
| **Tier 2（ネイティブ）** | `Blood v0.0.23` エンジン＆形式検証 | `concepts/genesis/quickstart/blood/` | Pure Blood (任意) | `@budget(max_heap_allocs: 0)` ゼロ GC Sparkless・`std.tasks` 多島並列 GBC 探索・BFS＋Tarjan SCC 形式モデル検査＋ミューテーション反証ゲート |

## いろいろな使い方 / Commands

```sh
# Tier 1: Node.js 20+ のみで即発声・ブレンド・因果トレース
node genesis.mjs say "あ'めがふって、き'くのはながさきました。" --voice orphan:0.6+yorukaze:0.4 --trace

# Tier 2: 単一 QR 声ゲノム（2,933 B）で直接発声・検査・コンパイル・交配
node genesis.mjs say --voice presets/orphan.gvox.txt
node genesis.mjs genome inspect presets/orphan.gvox.txt
node genesis.mjs genome compile --voicelaws out/custom.voicelaws.json --name my_voice --out out/my.gvox.txt
node genesis.mjs genome breed presets/orphan.gvox.txt out/my.gvox.txt --mix 0.4 --mutate 0.05 --out out/child.gvox.txt

# Tier 2: GBC v1 32-bit レジスタバイトコード探索 & 決定論的 LawBook 逆コンパイル
node genesis.mjs bytecode discover --domain coupled_oscillator --rounds 5 --out out/gbc.lawbook.json
node genesis.mjs bytecode discover --domain vocal_operators --mode ear --rounds 4 --out out/gbc-vocal.lawbook.json

# Tier 2 (Blood v0.0.23 導入環境): ネイティブゼロ GC 合成・多島並列探索・形式モデル検査
node genesis.mjs blood status
node genesis.mjs blood verify
node genesis.mjs blood verify --mermaid
node genesis.mjs blood say --genome presets/orphan.gvox.txt --out out/bgenesis.wav --no-play
node genesis.mjs blood discover --rounds 4 --islands 4 --pop 24 --out out/blood-gbc.lawbook.json
node genesis.mjs blood test

# 既存コマンド: WAV 適応・多ドメイン法則発見・監査・テスト
node genesis.mjs fit /path/to/my-voice.wav --kana "さくらがさく" --name my_voice
node genesis.mjs discover --domain coupled_oscillator --rounds 5 --out out/dynamics.lawbook.json
node genesis.mjs inspect presets/orphan.voicelaws.json
npm test
```

オフライン単一 HTML スタジオは `web/index.html` をブラウザで開くだけで動きます（CDN 不要・WebAudio 48 kHz）。

## クレジット・ライセンス / Credits & License

- エンジン元 / Upstream: [TTS-LABO](https://github.com/poidowl/TTS-LABO)（MIT, poidowl）
- 人間録音素材・WASM バイナリ・学習済みニューラルモデルへの依存なし / Zero bundled human recordings, WASM binaries, or neural model weights.
- MIT License — see [LICENSE](LICENSE).
