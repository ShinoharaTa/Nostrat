import {
  finalizeEvent,
  generateSecretKey,
  getPublicKey,
  nip19,
  verifyEvent,
} from "nostr-tools";
import { expect, test } from "vitest";

// 依存の更新で API が変わったことに気づくためのスモークテスト。通信はしない
test("nostr-tools で鍵の生成・変換・署名ができる", () => {
  const secretKey = generateSecretKey();
  expect(nip19.decode(nip19.nsecEncode(secretKey))).toEqual({
    type: "nsec",
    data: secretKey,
  });

  const event = finalizeEvent(
    { kind: 0, content: "{}", tags: [], created_at: 0 },
    secretKey,
  );
  expect(event.pubkey).toBe(getPublicKey(secretKey));
  expect(verifyEvent(event)).toBe(true);
});
