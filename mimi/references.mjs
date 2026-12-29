import path from "node:path";
import { render } from "./bridge.mjs";

const texts = [
  "あいうえお、かきくけこ、さしすせそ", "たちつてと、なにぬねの、はひふへほ",
  "まみむめも、やゆよ、らりるれろ、わをん", "がぎぐげご、ざじずぜぞ、だでど",
  "ばびぶべぼ、ぱぴぷぺぽ、きゃぎゅにょ", "ひゃびゅぴょ、みゃりゅ、ちょっとまって",
  "あしたのあさ、そらをみよう", "きれいなはながさいています",
  "おはようございます、げんきですか", "しずかなうみに、かぜがふく",
];
const records = [];
for (const voice of ["orphan", "hidamari"]) {
  for (const [i, text] of texts.entries()) {
    const id = voice + i;
    const file = path.join(process.argv[2], id + ".wav");
    records.push({ recording_id: id, source_recording_id: id, sentence_id: i,
      speaker_id: voice, resolved_wav_path: file, label_source: "synthetic",
      phones: render(text, file, voice) });
  }
}
console.log(JSON.stringify(records));
