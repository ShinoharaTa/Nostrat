import { finalizeEvent } from "nostr-tools/pure";
import { DEFAULT_RELAYS } from "./relays";
import { validateProfile, type Profile } from "./validation";

export function createAccountEvents(
  input: Profile,
  secretKey: Uint8Array,
  createdAt = Math.floor(Date.now() / 1000),
) {
  const result = validateProfile(input);
  if (!result.ok) throw new Error(Object.values(result.errors).join("\n"));
  const { name, displayName, about, website } = result.profile;
  // 空の任意項目は undefined なので JSON に含めない。
  const metadata = JSON.stringify({
    name,
    display_name: displayName,
    about,
    website,
  });
  return [
    { kind: 0, tags: [], content: metadata },
    { kind: 10002, tags: DEFAULT_RELAYS.map((url) => ["r", url]), content: "" },
    // フォローなし。リレー情報は kind 10002 だけに入れる。
    { kind: 3, tags: [], content: "" },
  ].map((event) =>
    finalizeEvent({ ...event, created_at: createdAt }, secretKey),
  );
}
