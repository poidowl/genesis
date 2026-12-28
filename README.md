# Genesis

**[Try the live Genesis demo / ブラウザでデモを試す](https://poidowl.github.io/genesis/demo/)**

**二段構え（Bloody Genesis `2.8.2-operators`）: 読める純 JS フロントドア × 代数鍛造所（厳密 `Z^7` 次元型検査・Union-Find E-Graph・多引数連鎖律区間双対公理証明） × リー代数 `VesselFlow` × `GVOX` 単一 QR 声ゲノム × `GBC v2` 閉ループ双対勾配バイトコード VM × ネイティブ `Blood v0.0.23` 音声逆変換＆本番直結 5 モデル有界網羅モデル検査**

ダウンロードして **1 コマンド打つだけ**で、純合成 96 文（**524.25 秒・人間録音 0 秒**）の倍音/息 2 系統分離から蒸留した本物の `{ U, A, P }` 規則表が、純 JS の **`FS01 (132 B/10ms) + Sparkless v2`**（既定ボイス **`orphan`**・48 kHz）で即座に鳴ります。
**必要なのは Node.js 20 以上だけ（`npm install` すら不要）。** WASM も、HuBERT も、PyWORLD も、C++ コンパイラも、外部音声ダウンロードも、`.venv` も一切いりません。`Blood v0.0.23` がある場合のみ、同じソースツリーからゼロ GC 48 kHz 合成・多島並列 `vocal_operators` 鍛造・盲目 WAV 逆変換 `Phi^-1`・本番関数直結の 5 モデル有界網羅モデル検査 `bgenesis` が解放されます。

**Requires only Node.js 20+ (zero `npm install`).** Two-Tier `2.8.2-operators` architecture: Tier 1 runs pure-JS **`FS01 + Sparkless v2`** backed by **524.25 s (0 s human recordings)** of readable `{ U, A, P }` laws (**`orphan`**, 48 kHz), plus **Algebra Forge** (strict `Z^7` dimensional unit typecheck across physical & vocal domains, Union-Find congruence-closure `EGraph`, collinear rule merge, macro-operator invention & certified multivariable Clarke interval-dual branch-and-bound axiom prover across all arguments of `bell`/`clamp`/`step`) and **Lie algebra tangent space `VesselFlowOp`** with lossless group-AST serialization. Tier 2 adds a **2,933 B single-QR voice genome (`GVOX v1`)**, **closed-loop differentiable 32-bit register bytecode forge (`GBC v2` 75-step ODE / vocal dual gradients + 2D Armijo line search + `when` guards + ring migration)**, and an optional native **`Blood v0.0.23`** engine with 48 kHz vocal forge, blind WAV inverse `Phi^-1`, and **5-model** production-connected exhaustive bounded model checking (finite-domain Kripke BFS + Tarjan bottom-SCC livelock liveness + fail-first mutation gates).

```sh
git clone https://github.com/poidowl/genesis && cd genesis && node genesis.mjs say
```

（従来の Python コマンド名でも、仮想環境・通信ゼロのまま即座に動きます / The Python wrapper also works instantly with zero venv or network:）

```sh
python3 quickstart.py say
```

### 英語の綴りから音素へ / English spelling to phones

```sh
node genesis.mjs g2p --trace "The planet moves."
```

[英語の読み規則と検証結果 / English G2P](concepts/genesis/english/README.md) ·
発音記号、強勢、読みを選んだ規則を JSON で返します。音声は生成しません。
The offline reader uses 233 independently authored entries and explicit rules. No CMUdict data is bundled.

## 二段構えの構成 / Two-Tier Architecture

| 段 / Tier | 層 / Layer | 配布物 / Shipped File | サイズ / Size | 中身 / Contents |
| --- | --- | --- | --- | --- |
| **Tier 1（読める玄関）** | 音素則・声・器・知 | `presets/orphan.voicelaws.json`, `fs01_vocalizer.mjs`, `presets/default.lawbook.json` | Pure JS / ~396 KB | **Node.js 20+ のみで即発声**。524.25 秒純合成蒸留 `{ U, A, P }` × 30 自由度リー群 `VesselOp` × 零 `eval` 記号 `LawBook` × `FS01 (132 B/10ms) + Sparkless v2`（WASM 0 B） |
| **Tier 1（代数鍛造所）** | `Z^7` 次元型・`EGraph`・区間証明 | `concepts/genesis/discovery/algebra_forge.mjs` | Pure JS | 厳密 `Z^7` 物理/音声次元型検査（Gate 1b）・Union-Find＋合同閉包 `EGraph` 等価飽和・共線ルール統合・マクロ演算子自動発明・多引数連鎖律 Clarke 区間双対分枝限定法による公理証明 |
| **Tier 1（時間変化流）** | リー代数接空間 `g_vessel` | `concepts/genesis/operators/vessel_flow.mjs` | Pure JS | `log` / `exp` / リー括弧 / 3 次 BCH / `VesselFlowOp` 点ごと群逆元・合成・部分群ベキ `scale(k)` 完全可逆 JSON 保存・盲目 PCM 接空間抽出・`say --flow` |
| **Tier 2（極限凝縮）** | 単一 QR 声 DNA `GVOX v1` | `presets/orphan.gvox.txt`, `gvox.mjs` | **2,933 B** (<= 2,953 B) | 396 KB の `orphan` 音素則＋器を **標準 QR コード 1 枚（Version-40-L）** に圧縮（135 分の 1・母音ゼロ 64 文字呪文・固有基底×リー群交配対応） |
| **Tier 2（閉ループ微分）** | バイトコード VM `GBC v2` | `concepts/genesis/discovery/bytecode.mjs` | Pure JS | 32 bit 固定長レジスタ VM＋75 ステップ閉ループ ODE / 音声双対勾配＋2D Armijo 直線探索＋条件ガード `when`＋交叉＋リング移住＋`EGraph` 逆コンパイル |
| **Tier 2（ネイティブ）** | `Blood v0.0.23` エンジン＆モデル検査 | `concepts/genesis/quickstart/blood/` | Pure Blood (任意) | ゼロ GC Sparkless・`std.tasks` 多島並列 `GBC v2` 鍛造（`Z^4` 次元検査＋Armijo 双対勾配）・盲目 WAV 逆変換 `Phi^-1`・**本番コード直結 5 モデル有界網羅モデル検査**（BFS＋Tarjan 終端 SCC 活性＋ミューテーション反証ゲート） |

## いろいろな使い方 / Commands

```sh
# Tier 1: Node.js 20+ のみで即発声・ブレンド・リー代数フロー・因果トレース
node genesis.mjs say "あ'めがふって、き'くのはながさきました。" --voice orphan:0.6+yorukaze:0.4 --trace
node genesis.mjs say "こんにちは、じぇねしすです。" --flow whisper_attack:0.6+warm_sigh:0.4 --no-play

# Tier 1: 代数簡約（E-graph + 共線統合）＆マクロ演算子発明＋公理証明
node genesis.mjs discover --domain coupled_oscillator --rounds 5 --simplify --invent-algebra --out out/dynamics.lawbook.json --out-algebra out/dynamics.algebra.json

# Tier 2: 単一 QR 声ゲノム（2,933 B）で直接発声・検査・コンパイル・交配
node genesis.mjs say --voice presets/orphan.gvox.txt
node genesis.mjs genome inspect presets/orphan.gvox.txt
node genesis.mjs genome compile --voicelaws out/custom.voicelaws.json --name my_voice --out out/my.gvox.txt
node genesis.mjs genome breed presets/orphan.gvox.txt out/my.gvox.txt --mix 0.4 --mutate 0.05 --out out/child.gvox.txt

# Tier 2: GBC v2 微分可能バイトコード探索（リング移住）& E-graph 逆コンパイル
node genesis.mjs bytecode discover --domain coupled_oscillator --rounds 5 --islands 3 --out out/gbc.lawbook.json
node genesis.mjs bytecode discover --domain vocal_operators --mode ear --rounds 4 --islands 3 --out out/gbc-vocal.lawbook.json

# Tier 2 (Blood v0.0.23 導入環境): ネイティブゼロ GC 合成・音声/力学多島探索・盲目逆変換・5 モデル有界網羅モデル検査
node genesis.mjs blood status
node genesis.mjs blood verify
node genesis.mjs blood verify --mermaid
node genesis.mjs blood say --genome presets/orphan.gvox.txt --out out/bgenesis.wav --no-play
node genesis.mjs blood discover --domain coupled_oscillator --rounds 4 --islands 4 --pop 24 --out out/blood-gbc.lawbook.json
node genesis.mjs blood discover --domain vocal_operators --rounds 4 --islands 4 --pop 24 --out out/blood-vocal.lawbook.json
node genesis.mjs blood invert out/bgenesis.wav --name my_voice --out out/blood-inv.vessel.json
node genesis.mjs blood test

# 既存コマンド: WAV 適応・監査・テスト
node genesis.mjs fit /path/to/my-voice.wav --kana "さくらがさく" --name my_voice
node genesis.mjs inspect presets/orphan.voicelaws.json
npm test
```

オフライン単一 HTML スタジオは `web/index.html` をブラウザで開くだけで動きます（CDN 不要・WebAudio 48 kHz）。

## クレジット・ライセンス / Credits & License

- エンジン元 / Upstream: [TTS-LABO](https://github.com/poidowl/TTS-LABO)（MIT, poidowl）
- 人間録音素材・WASM バイナリ・学習済みニューラルモデルへの依存なし / Zero bundled human recordings, WASM binaries, or neural model weights.
- MIT License — see [LICENSE](LICENSE).
