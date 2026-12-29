// Build the offline file from the same source as the CLI. This small linker
// supports only this project's static imports, named exports and Sparkless CJS.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const read = name => readFileSync(new URL(name, root), "utf8").replace(/\r\n/g, "\n");
const quick = "concepts/genesis/quickstart/";
const key = path => "units[" + JSON.stringify(path) + "]";

export function buildStudio() {
  const done = new Set(), active = new Set();
  const code = ['"use strict";', 'const units = Object.create(null);'];
  function link(path) {
    if (done.has(path)) return key(path);
    if (active.has(path) || !/^(concepts|src|neon)\/[\w/.-]+\.[mc]js$/.test(path))
      throw Error("Unsupported dependency " + path);
    active.add(path);
    const relative = rel => link(posix.join(posix.dirname(path), rel));
    const names = new Set();
    let body = read(path);
    if (path === "concepts/genesis/on_air/sparkless.cjs") {
      body = "const module = {};\n" + body + "\nreturn module.exports;";
    } else {
      body = body.replace(/^import\s+(\{[^}]*\}|[\w$]+)\s+from\s+["'](\.[^"']+)["'];?/gm,
        (_, what, rel) => "const " + what.replace(/\s+as\s+/g, ":") + " = " + relative(rel) + ";");
      body = body.replace(/^export\s+(const|function|class)\s+(\w+)/gm, (_, kind, name) => {
        names.add(name);
        return kind + " " + name;
      }).replace(/^export\s*\{([^}]*)\}(?:\s+from\s+["'](\.[^"']+)["'])?;?/gm, (_, list, rel) => {
        for (const id of list.split(",").map(x => x.trim()).filter(Boolean)) {
          if (!/^\w+$/.test(id)) throw Error("Unsupported export in " + path);
          names.add(id);
        }
        return rel ? "const {" + list + "} = " + relative(rel) + ";" : "";
      });
      if (/^\s*(import|export)\b/m.test(body)) throw Error("Unexpected module syntax in " + path);
      body += "\nreturn {" + [...names].join(",") + "};";
    }
    code.push(key(path) + "=(()=>{\n" + body + "\n})();");
    active.delete(path);
    done.add(path);
    return key(path);
  }
  const presets = {};
  for (const name of ["orphan.vessel", "hidamari.vessel", "orphan.voicelaws", "default.lawbook"])
    presets[name] = JSON.parse(read(quick + "presets/" + name + ".json"));
  const entry = link(quick + "web/studio.mjs");
  code.push(entry + ".start(" + JSON.stringify(presets) + ");");
  const script = ("/*\n" + read("LICENSE") + "*/\n(()=>{\n" + code.join("\n") + "\n})();")
    .replace(/<\/script/gi, "<\\/script");
  const hash = createHash("sha256").update(script).digest("base64");
  const template = read(quick + "web/index.html");
  for (const marker of ["@SCRIPT_HASH@", "<!--GENESIS_JS-->"]) {
    if (template.split(marker).length !== 2) throw Error("Bad studio template " + marker);
  }
  return template.replace("@SCRIPT_HASH@", hash)
    .replace("<!--GENESIS_JS-->", () => "<script>" + script + "</script>");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const html = buildStudio();
  const target = new URL("web/index.html", root);
  if (process.argv.includes("--check")) {
    if (read("web/index.html") !== html) throw Error("Stale web/index.html. Run npm run studio.");
  } else writeFileSync(target, html);
  console.log("web/index.html · " + Buffer.byteLength(html) + " bytes");
}
