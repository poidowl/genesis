# English pronunciation and speech

Use Node.js 20+ with no dependencies. Use `say --lang en` to render speech. Use `g2p` for phone data alone.

```sh
node genesis.mjs say --lang en "I record a record." --voice kawaii --no-play --out record.wav
node genesis.mjs say --lang en "The planet moves." --style lively --focus 2 --ending fall --trace --json
```

The [speech planner](speak.mjs) uses the reader below, groups words into phrases and
assigns stress, timing and articulation. The planner and hand-shaped voices come from
the MIT Genesis English prototype. The pronunciation data is the independent list below.
The [shared renderer](../quickstart/speech.mjs) turns this plan into a 48 kHz WAV.

- `--style` accepts conversational, plain, lively or reflective. `--speed` ranges from 0.6 to 1.65.
- `--focus` accepts auto, none or a spoken word number starting at 1. The JavaScript API counts from 0.
- `--ending` accepts auto, rise, fall, fall-rise or level.
- Both English commands support `--no-reduction`, `--strict`, `--trace` and `--dictionary FILE`.

### Readings only

```sh
node genesis.mjs g2p --trace "I record a record. The planet moves."
node genesis.mjs g2p --no-reduction "planet"
node genesis.mjs g2p --strict -- "-1,042.07"
```

The reader and command are part of Genesis under the [MIT license](../../../LICENSE).

## What the reader does

`readEnglish(text, options)` in [words.mjs](words.mjs) returns one row per spoken token.
Each row contains the original `word`, the ARPAbet `phones`, the reading's `source`, and trailing punctuation in `after`.
Numbers on vowels mark stress. For example, `planet` becomes `P L AE1 N AH0 T`.
In the trace, the single written `e` starts as `EH`. Away from primary stress, the reader
reduces this vowel to `AH` before the final `t`. Switch that operation off with
`--no-reduction` or `reduceUnstressed: false` and the result is `P L AE1 N EH0 T`.
This switch controls the explicit vowel reduction step. Inherently weak suffixes such as
`-tion` retain their own pronunciations.

The parser, tokenization, numeral expansion, letter names, contextual cues and ending
helpers follow the existing MIT Genesis English reader. The spelling rules and
[233-entry list](lexicon.mjs) started from Tenko's independently authored prototype.
No previous pronunciation list was imported. No dictionary is downloaded.
The list includes irregular words, number names and function words.
It has the same contents in the prototype and both revisions.

| Source in JSON | How the reading was selected |
| --- | --- |
| `lexicon` | Match in the 233-entry list |
| `number` | Number words from that list, including decimals and digit sequences |
| `context` | Local cues for record, present, live, read and the before a vowel |
| `letters` | Letter names for an unknown uppercase string of up to five letters |
| `morphology` | A known stem with a contraction or inflection |
| `guess` | Approximate spelling rules, including inferred stems and spelling fallback |
| `cmu` | A caller-provided entry in CMU-style format. The label preserves reader compatibility and does not identify a data supplier. |

In a guess, initial clusters, weak endings and letter groups precede single-letter rules.
The reader assigns primary stress over eligible nuclei. For inflections it tries to recover
the stem first. The last sound determines which ending to append. A sibilant in `watches`
needs another syllable. The final consonants in `jumped` and `played` need different endings.
Use `trace: true` to see the steps on guesses and the recovered stem on known inflections.
Grapheme offsets count from zero in the reconstructed stem. Other sources can have an empty trace.
`--strict` rejects the `guess` path. It still permits the other sources, including initialisms
and known-stem inflections. The tokenizer handles ASCII English words, apostrophes, numbers and
common punctuation. Unsupported characters produce an error.

### Optional external readings

Both Node commands accept local files. `--dictionary FILE` reads a user-selected UTF-8
file for that invocation. One entry per line, word followed by space-separated ARPAbet.
`parseCMU(text)` keeps the first pronunciation of a spelling, accepts numbered variants
and rejects unknown phone symbols. The file stays outside the package.
You are responsible for permission and attribution for any external data you choose.

```js
import { parseCMU, readEnglish } from "./concepts/genesis/english/words.mjs";

const dictionary = parseCMU("READ R EH1 D");
const rows = readEnglish("I read.", { dictionary, edited: new Set(["read"]), trace: true });
console.log(rows);
```

The API accepts a per-call map of normalized lowercase spellings to phone arrays.
An external entry overrides an ordinary built-in reading. Context and numeric expansion
take precedence unless an entry is explicitly pinned with the API's `edited` set.

## Evidence

Run `node --test test/english-g2p.test.mjs` from the source repository. The tests send the
word lists through `node genesis.mjs g2p` and print every discrepancy. A test passing
means the stated behavior or fixture integrity was verified. Check the separate exact
counts for pronunciation. These small hand-written American English targets allow one
reading per word. Dialects and alternative readings can differ.

| Fixture | Prototype | First revision | Current | Current, reduction off |
| --- | ---: | ---: | ---: | ---: |
| Development, 50 words | 36 | 47 | 47 | 39 |
| First transfer, 40 words | 28 | 29 | 33 | 31 |
| Separate check, 48 words | 32 | — | 35 | 32 |

- The development set came with the prototype. All 50 are guesses. The remaining misses are `monk`, `comb` and `piano`.
- A separate author supplied the first transfer set without seeing the code. Seven words already had built-in entries. The first revision fixed `whale` and `smiled` but lost the glide in `musician`. Using this result to revise the rules makes those 40 words development evidence now. The current score on their 33 guesses is 26.
- Another author supplied the 48-word check without seeing the code. The current reader was frozen before scoring. All 48 took the guess path. Versus the prototype, `ribbon`, `kitten`, `energy` and `hospital` became exact. `vacation` regressed from `V EY0 K EY1 SH AH0 N` to `V AE0 K EY1 SH AH0 N`. Removing the explicit reduction step loses three exact matches. Ignoring stress gives 37/48.
- In fixture order, exact results were 12/12 monosyllables, 11/12 inflections, 9/12 disyllables and 3/12 words of three or more syllables. The small sample does not establish a population improvement. The reader still misplaces stress, misses secondary stress, guesses the wrong soft g in `tiger` and overgeneralizes vowel shortening. Spelling alone cannot resolve every reading.

The fixtures are separate from runtime code. Their hashes are pinned in the tests.
Reader SHA-256 for the 48-word check is `2589debcb2751d55292c4d772bba36553c08fb1bb962b57286b6f020d61215cd`.
These are phone-sequence comparisons, including stress. They do not measure listener
preference, intelligibility or ASR error. No prior sealed sentence set was used.

## Distribution

`node genesis.mjs pack out/standalone` includes this reader, its command, the 233 entries,
this guide and the project's MIT license. It excludes G2P evaluation fixtures and external
dictionaries. Run `node out/standalone/genesis.mjs g2p --trace "Bright stars"` to inspect the
packaged reader. English G2P is isolated from the existing Japanese `say` path and the web demo.
