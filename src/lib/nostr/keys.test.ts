import { expect, it } from "vitest";
import { decode } from "nostr-tools/nip19";
import { getPublicKey } from "nostr-tools/pure";
import { createBackupText, generateKeys } from "./keys";

it("公開鍵と秘密鍵を復元でき、バックアップに両方と注意書きがある", () => {
  const keys = generateKeys();
  const secret = decode(keys.nsec);
  expect(secret.type).toBe("nsec");
  expect(keys.secretKey).toBeInstanceOf(Uint8Array);
  expect(keys.secretKey.length).toBe(32);
  expect(
    secret.type === "nsec" &&
      secret.data.every((byte, i) => byte === keys.secretKey[i]),
  ).toBe(true);
  expect(decode(keys.npub)).toEqual({
    type: "npub",
    data: getPublicKey(keys.secretKey),
  });
  expect(keys.publicKey).toBe(getPublicKey(keys.secretKey));
  const date = new Date(0);
  const text = createBackupText(keys, date);
  for (const part of [
    keys.npub,
    keys.nsec,
    date.toISOString(),
    "誰にも教えない",
    "勝手に投稿やプロフィール変更",
    "ログインできなくなり、再発行できません",
  ])
    expect(text.includes(part)).toBe(true);
});
