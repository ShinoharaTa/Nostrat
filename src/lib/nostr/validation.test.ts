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
