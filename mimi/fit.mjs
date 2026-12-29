import fs from "node:fs";
import { fit } from "./bridge.mjs";

await fit(JSON.parse(fs.readFileSync(0, "utf8")), process.argv[2]);
