import { createBackupText } from "$lib/nostr/keys";

/** コピーできたときだけ true を返す。拒否や非対応は false。 */
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** バックアップの保存を始め、ファイル名を返す。保存できたかどうかは検知できない。 */
export function downloadBackup(keys: Parameters<typeof createBackupText>[0]) {
  const filename = `nostr-key-${keys.npub.slice(0, 12)}.txt`;
  const url = URL.createObjectURL(
    new Blob([createBackupText(keys, new Date())], {
      type: "text/plain;charset=utf-8",
    }),
  );
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
  } finally {
    // 直後に破棄すると保存に失敗するブラウザがあるため、1 秒だけ待つ。
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return filename;
}
