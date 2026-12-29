# 日本語のモーラ内抑揚を比較する

同じ声、音素長、乱数シード108で A（通常）と B（抑揚表を適用）を WAV に保存する実験用 CLI。再生や通信はしない。Node 20+ のみ。通常の say は変わらない。

本人が許諾した音声と対応する読みを使う。既存の学習・未見分割を維持し、学習音声だけを train に列挙する。test は未見文の読みだけ。既存の日本語カセットは voiceLaws（任意）で指定。パスは split.json 基準。例は形式のみで、文脈ごとに有声例が最低2件必要。

```json
{
  "voiceLaws": "local.voicelaws.json",
  "train": [
    {"wav":"01.wav","kana":"あさ'のひかり"},
    {"wav":"02.wav","kana":"そら'のあおさ"}
  ],
  "test":["もり'のみどり"],
  "strength":1
}
```

```sh
node tools/mora/check.mjs
node tools/mora/compare.mjs ~/private/split.json ~/private/ab
node tools/mora/compare.mjs ~/private/split.json ~/private/edited ~/private/ab/contours.json
```

出力には Git 外の新規ディレクトリを使い、音声と表は手元に留める。0-A.wav と 0-B.wav から順に比較する。3引数目を指定すれば編集した表を使い再計測を省ける。strength は 0（変更なし）〜1。report.json は各出力 WAV の 10 ms ごとの有声 F0（-55 dB 超）の第95−第5百分位差を半音で表示。声色・自然さは測っていない。既存の別測定とは抽出器と統計量を合わせてから比較する。

[Pyxel の発話計画](https://github.com/harukaappscreate/pyxel-zundamon/blob/main/zundamon/prosody.py) を設計の参考にした。こちらは音声から Genesis の HSMM で境界を推定し、子音開始・中央と母音開始・25%・中央・75%・末尾で測定。各点の st は発話中央音高からの半音差、gainDb は子音・母音ごとの中央レベルからの差。2件未満は null で、その点に接する区間は従来値を維持する。合成直前に線形補間し、音高は平均対数周波数のずれを補正して最大±12半音、音量は最大±4 dB の変更に制限する。ニューラル推論、外部重み、波形の貼り付けはない。

規則は疑問形等の句モード、句内位置、アクセント、前後と自身の母音（撥音を含む）の組合せから、順に母音情報、アクセント、句モードを外して探す。落ち目は句内最初のアポストロフィで示す。無標記では高低を推測しない。促音は対象外、長音は母音に含める。既存の子音・母音長を変えないためリズムの転写は対象外。HSMM の誤対応や F0 の倍音誤り、句頭句末の例不足に注意。
