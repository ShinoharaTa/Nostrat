export interface Profile {
  name: string;
  displayName?: string;
  about?: string;
  website?: string;
}

const fields = [
  ["name", "名前", 64],
  ["displayName", "表示名", 100],
  ["about", "自己紹介", 2000],
  ["website", "ウェブサイト", 2048],
] as const;

function validWebsite(value: string) {
  // URL が自動で取り除く改行や制御文字も、解析前に拒否する。
  if (/[\p{Cc}\p{Zl}\p{Zp}]/u.test(value)) return false;
  const url = value.trim();
  return (
    !url ||
    (/^https?:\/\/[^/\s\\]/i.test(url) &&
      !/[\s\\]/u.test(url) &&
      URL.canParse(url))
  );
}

export function validateProfile(input: Profile) {
  const errors: Partial<Record<keyof Profile, string>> = {};
  const profile: Profile = { name: input.name.trim() };
  for (const [key, label, max] of fields) {
    const raw = input[key] ?? "";
    const value = raw.trim();
    if (key === "name" && !value) errors.name = "名前を入力してください。";
    else if (Array.from(value).length > max)
      errors[key] = label + "は" + max + "文字以内で入力してください。";
    else if (key === "website" && !validWebsite(raw))
      errors.website =
        "http:// または https:// で始まる正しいURLを入力してください。";
    else if (value) profile[key] = value;
  }
  return Object.keys(errors).length
    ? { ok: false as const, errors }
    : { ok: true as const, profile };
}
