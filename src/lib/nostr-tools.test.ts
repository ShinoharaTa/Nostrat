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

  // finalizeEvent は検証済みの印を付け、verifyEvent はそれを見て計算を省く。
  // structuredClone で印を落とし、実際に署名を検証させる
  expect(verifyEvent(structuredClone(event))).toBe(true);
  expect(verifyEvent({ ...structuredClone(event), content: "改ざん" })).toBe(
    false,
  );
});
