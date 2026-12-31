import { generateSecretKey, getPublicKey } from "nostr-tools/pure";
import { nsecEncode, npubEncode } from "nostr-tools/nip19";

export function generateKeys() {
  const secretKey = generateSecretKey();
  const publicKey = getPublicKey(secretKey);
  return {
    secretKey,
    publicKey,
    nsec: nsecEncode(secretKey),
    npub: npubEncode(publicKey),
  };
}

export function createBackupText(
  { npub, nsec }: Pick<ReturnType<typeof generateKeys>, "npub" | "nsec">,
  createdAt: Date,
) {
  return [
    "Nostr アカウントのバックアップ",
    "作成日時（UTC）: " + createdAt.toISOString(),
    "",
    "公開鍵（人に教えても大丈夫です）",
    npub,
    "",
    "秘密鍵（誰にも教えないでください）",
    nsec,
    "",
    "秘密鍵が他人に知られると、あなたのアカウントで勝手に投稿やプロフィール変更をされてしまいます。",
    "秘密鍵をなくすとログインできなくなり、再発行できません。このファイルは自分だけが見られる場所に保管してください。",
  ].join("\n");
}
