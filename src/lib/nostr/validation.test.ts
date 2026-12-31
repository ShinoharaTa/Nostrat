import { it, expect } from "vitest";
import { validateProfile } from "./validation";

it.each(["", " 　", "あ".repeat(65)])("名前の入力エラーを返す", (name) => {
  expect(validateProfile({ name })).toMatchObject({
    ok: false,
    errors: { name: expect.stringMatching(/名前/) },
  });
});

it.each([
  "example.org",
  "https://",
  "https:///example.org",
  "http://[",
  "javascript:alert(1)",
  "https://a\nb.jp",
  "https://a.jp/\u0000",
  "https://a.jp/\r",
  "https://a.jp/a b",
])("不正なURLを拒否する", (website) => {
  expect(validateProfile({ name: "花", website })).toMatchObject({
    ok: false,
    errors: { website: expect.any(String) },
  });
});

it.each(["http://example.com", "https://例え.jp/花"])(
  "前後の空白を除いて受け付ける",
  (website) => {
    const name = "🌸".repeat(64);
    expect(
      validateProfile({
        name: " " + name,
        website,
        about: "　",
        displayName: " 花 ",
      }),
    ).toEqual({ ok: true, profile: { name, website, displayName: "花" } });
  },
);

it("任意項目の上限を確認する", () => {
  const result = validateProfile({
    name: "花",
    about: "花".repeat(2001),
    displayName: "花".repeat(101),
    website: "https://a.jp/" + "a".repeat(2048),
  });
  expect(result).toMatchObject({
    ok: false,
    errors: {
      about: expect.any(String),
      displayName: expect.any(String),
      website: expect.any(String),
    },
  });
});

it.each(["\t", "\u0000", "\u202e", "\u2066", "\u200f", "\ud800", "\udfff"])(
  "制御文字や孤立サロゲートを拒否する",
  (char) => {
    const value = "花" + char;
    expect(
      validateProfile({
        name: value,
        displayName: value,
        about: value,
        website: "https://example.org/" + char,
      }),
    ).toMatchObject({
      ok: false,
      errors: {
        name: expect.any(String),
        displayName: expect.any(String),
        about: expect.any(String),
        website: expect.any(String),
      },
    });
  },
);
it.each(["\n", "\r\n", "\u2028", "\u2029"])(
  "改行は自己紹介だけで許可する",
  (line) => {
    const value = "花" + line + "月";
    expect(validateProfile({ name: value, displayName: value })).toMatchObject({
      errors: { name: expect.any(String), displayName: expect.any(String) },
    });
    expect(
      validateProfile({ name: "👩‍💻", displayName: "👩‍💻", about: value }),
    ).toEqual({
      ok: true,
      profile: { name: "👩‍💻", displayName: "👩‍💻", about: value },
    });
  },
);
it.each(["\u200b", "\u3164", "\u200d ", "\ufeff", "\u2800"])(
  "不可視文字だけの名前を拒否する",
  (value) => {
    expect(validateProfile({ name: value, displayName: value })).toMatchObject({
      errors: {
        name: expect.stringContaining("見える文字"),
        displayName: expect.stringContaining("見える文字"),
      },
    });
  },
);
it.each(["name", "displayName", "about", "website"])(
  "%s への秘密鍵の貼り付けを拒否する",
  (key) => {
    for (const prefix of ["nsec1", "NsEc1"])
      expect(
        validateProfile({
          name: "花",
          [key]: "https://example.org/" + prefix + "test",
        }),
      ).toMatchObject({
        errors: {
          [key]: "秘密鍵（nsec）は公開プロフィールに入力しないでください。",
        },
      });
  },
);
it.each([
  "https://user@example.org",
  "https://:pass@example.org",
  "https://.",
  "https://../",
])("認証情報やドットだけのホストを拒否する", (website) => {
  expect(validateProfile({ name: "花", website })).toMatchObject({
    errors: {
      website:
        "http:// または https:// で始まる正しい URL を入力してください。",
    },
  });
});
