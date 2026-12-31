import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const html = readFileSync("build/index.html", "utf8");
const url = "https://nostrat.shino3.net/";
assert(html.includes(`rel="canonical" href="${url}"`));
for (const [name, value] of Object.entries({
  "og:url": url,
  "og:image": url + "ogp.png",
  "og:image:width": "1200",
  "og:image:height": "630",
  "twitter:image": url + "ogp.png",
  "twitter:card": "summary_large_image",
})) {
  assert(html.includes(`"${name}" content="${value}"`), name);
}

for (const [file, width, height] of [
  ["ogp.png", 1200, 630],
  ["apple-touch-icon.png", 180, 180],
  ["favicon.png", 32, 32],
  ["favicon.svg"],
]) {
  const data = readFileSync("build/" + file);
  if (file !== "ogp.png") assert(html.includes(`href="/${file}"`), file);
  if (width) {
    assert.equal(data.readUInt32BE(16), width, file);
    assert.equal(data.readUInt32BE(20), height, file);
  }
}

// SvelteKit の起動コードはビルドごとに変わる。出力形式が変わったら配信前に止める。
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
assert.equal(scripts.length, 1);
const hash = createHash("sha256").update(scripts[0][1]).digest("base64");
const path = "build/_headers";
const headers = readFileSync(path, "utf8");
assert(headers.includes("script-src 'self' 'sha256-STARTUP_HASH'"));
writeFileSync(path, headers.replace("STARTUP_HASH", hash));
