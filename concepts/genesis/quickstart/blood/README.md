# bgenesis — Native Blood (`v0.0.23`) Engine & Formal Verifier

Zero-GC, zero-unsafe, zero-C-FFI native companion engine for Genesis (`2.7.0-operators`).

- **Note:** The default Genesis front door (`node genesis.mjs say`) runs on **Node.js 20+ only** without requiring Blood.
- **`bgenesis`** unlocks Blood's full systems potential against the exact same `GVOX` single-QR voice genome (`presets/orphan.gvox.txt`, `2,933 B`) and `GBC v1` bytecode format:
  - `src/math_dsp.blood` — `Xoshiro128**`, `fft256`, `ifft960`, PCM16 WAV codec, vowel-free `gvox1:` + RFC-1951 inflate
  - `src/sparkless.blood` — zero-allocation (`@budget(max_heap_allocs: 0)`) `Sparkless v2` decoder & `FS01` (132 B/10ms) vocal compiler
  - `src/gvox.blood` — native `GVOX v1` eigen-tensor reconstructor & privacy auditor (`<= 2,953 B`)
  - `src/japanese.blood` — pure-Blood Japanese normalizer, mora resolver, Tokyo devoicing guard & `U/A/P` trajectory planner
  - `src/bytecode_forge.blood` — zero-allocation `GBC v1` register VM + concurrent multi-island discovery (`std.tasks.run_workers`) + `genesis.lawbook.v1` decompiler
  - `src/formal_verify.blood` — exhaustive BFS + iterative Tarjan SCC verifier & fail-first mutation gate (3 Genesis invariants)

## Commands

```sh
blood test
blood check
blood lint
blood build -o ../../../../out/bgenesis
```

## GVOX controls in native Japanese speech

`bgenesis say` interprets the vessel relative to the shipped, quantized
`orphan.gvox.txt`. GVOX v1 carries no per-file reference vessel or median
pitch. Native speech uses the wire values of that preset and the 7.376 st
pitch pivot from JS quickstart. JS keeps its full-precision JSON reference.
The two planners need not produce identical samples.

- Slots 0–10 shape the spectral envelope. Slot 2 (`c0`) stays neutral because
  the compiler normalizes spectral power and level has a separate control.
- Slots 11–15 scale aperiodic power. Slot 16 still controls Sparkless depth.
- Slots 17–23 control pitch range, center, contour and level. The CLI pitch
  offset is applied after these controls.
- Slots 24–28 adjust speed, vowel balance, gaps, final length and carry from
  the preceding phone. The leading 8 and trailing 12 hops are fixed.
  Log-duration adjustments other than speed are bounded to ±1 before
  exponentiation. Slot 29 adjusts noise-dominant frames and 30 the breath
  at phrase endings.

Build the binary as above, then run `npm test` at the repository root.
The native integration test also accepts `BGENESIS=/path/to/bgenesis`.
Without a binary that suite is skipped. The tests compare timing and PCM
responses to edits. They do not rate perceived voice quality.

## Native envelope grid

The 48 kHz fitter samples every second bin of a 1024-point FFT. Envelope
index 64 therefore represents 6 kHz and index 128 represents 12 kHz.
46.875 Hz is the half-bin floor used for log-frequency calculations.
Correcting the previous half-width grid changes native `say` output, even
with the default genome. The FS01 format and `decode-fs01` are unchanged.
