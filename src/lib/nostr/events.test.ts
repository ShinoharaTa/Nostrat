import { it, expect } from "vitest";
import { verifyEvent } from "nostr-tools/pure";
import { generateKeys } from "./keys";
import { createAccountEvents } from "./events";

const keys = generateKeys();
it("プロフィール、読み書きリレー、空のフォローリストを同じ鍵で署名する", () => {
  const events = createAccountEvents(
    {
      name: " 花 ",
      displayName: "はな",
      about: "こんにちは",
      website: "https://example.org",
    },
    keys.secretKey,
    123,
  );
  expect(events).toMatchObject([
    { kind: 0, tags: [] },
    {
      kind: 10002,
      content: "",
      tags: [
        "wss://yabu.me",
        "wss://r.kojira.io",
        "wss://relay-jp.shino3.net",
        "wss://relay.nostr.wirednet.jp",
      ].map((url) => ["r", url]),
    },
    { kind: 3, tags: [], content: "" },
  ]);
  expect(JSON.parse(events[0].content)).toEqual({
    name: "花",
    display_name: "はな",
    about: "こんにちは",
    website: "https://example.org",
  });
  for (const event of events) {
    expect(event).toMatchObject({ pubkey: keys.publicKey, created_at: 123 });
    expect(verifyEvent(structuredClone(event))).toBe(true);
    const changed = structuredClone(event);
    changed.content += "!";
    expect(verifyEvent(changed)).toBe(false);
  }
});

it("空欄の任意項目は省き、不正な入力には署名しない", () => {
  expect(
    JSON.parse(
      createAccountEvents({ name: "花", about: " " }, keys.secretKey)[0]
        .content,
    ),
  ).toEqual({ name: "花" });
  expect(() => createAccountEvents({ name: " " }, keys.secretKey)).toThrow(
    /名前/,
  );
});
