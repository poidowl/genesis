// Node-only boundary. The reader has no filesystem access or network fallback.
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { parseCMU, readEnglish } from "./words.mjs";

export function g2p(args) {
  const { positionals, values } = parseArgs({
    args, allowPositionals: true, options: {
      dictionary: { type: "string" }, strict: { type: "boolean" },
      trace: { type: "boolean" }, "no-reduction": { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) {
    console.log("node genesis.mjs g2p [--trace] [--strict] [--dictionary FILE] [--no-reduction] -- TEXT");
    console.log("English to stressed ARPAbet only. JSON on stdout. Use -- before negative numbers.");
    return;
  }
  if (!positionals.length) throw new Error("g2p requires English text. See g2p --help.");
  const dictionary = values.dictionary === undefined ? undefined :
    parseCMU(readFileSync(values.dictionary, "utf8"));
  const rows = readEnglish(positionals.join(" "), {
    dictionary, strict: values.strict, trace: values.trace,
    reduceUnstressed: !values["no-reduction"],
  });
  console.log(JSON.stringify(rows, null, 2));
}
