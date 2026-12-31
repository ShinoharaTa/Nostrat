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
  ["website", "Web サイト", 2048],
] as const;

function validWebsite(value: string) {
  const url = value.trim();
  if (!url) return true;
  if (
    !/^https?:\/\/[^/\s\\]/i.test(url) ||
    /[\s\\]/u.test(url) ||
    !URL.canParse(url)
  )
    return false;
  const parsed = new URL(url);
  return !parsed.username && !parsed.password && !/^\.+$/.test(parsed.hostname);
}

function unsafeText(key: keyof Profile, raw: string) {
  const text = key === "about" ? raw.replace(/[\r\n]/g, "") : raw;
  return (
    /[\p{Cc}\p{Cs}\p{Bidi_Control}]/u.test(text) ||
    (key !== "about" && /[\p{Zl}\p{Zp}]/u.test(text))
  );
}

export function validateProfile(input: Profile) {
  const errors: Partial<Record<keyof Profile, string>> = {};
  const profile: Profile = { name: input.name.trim() };
  for (const [key, label, max] of fields) {
    const raw = input[key] ?? "";
    const value = raw.trim();
    if (/nsec1/i.test(raw))
      errors[key] = "秘密鍵（nsec）は公開プロフィールに入力しないでください。";
    else if (unsafeText(key, raw))
      errors[key] = label + "に使用できない文字が含まれています。";
    else if (
      (key === "name" || key === "displayName") &&
      /[^\p{Z}]/u.test(raw) &&
      !/[^\p{Default_Ignorable_Code_Point}\p{Cf}\p{M}\p{Z}\u2800]/u.test(raw)
    )
      errors[key] = label + "には見える文字を1文字以上入力してください。";
    else if (key === "name" && !value) errors.name = "名前を入力してください。";
    else if (Array.from(value).length > max)
      errors[key] = label + "は" + max + "文字以内で入力してください。";
    else if (key === "website" && !validWebsite(raw))
      errors.website =
        "http:// または https:// で始まる正しい URL を入力してください。";
    else if (value) profile[key] = value;
  }
  return Object.keys(errors).length
    ? { ok: false as const, errors }
    : { ok: true as const, profile };
}
