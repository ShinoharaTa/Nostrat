import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { DEFAULT_RELAYS } from "./relays";

test("CSP の connect-src は登録先のリレーだけを許可する", () => {
  const headers = readFileSync("static/_headers", "utf8");
  const csp = headers.match(/^\s*Content-Security-Policy: (.+)$/m)?.[1];
  const sources = csp
    ?.split(";")
    .map((directive) => directive.trim().split(/\s+/))
    .filter(([name]) => name === "connect-src");
  expect(sources).toHaveLength(1);
  expect(sources?.[0].slice(1).sort()).toEqual([...DEFAULT_RELAYS].sort());
});
