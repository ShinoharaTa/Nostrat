import { render } from "svelte/server";
import { expect, test } from "vitest";
import Page from "./+page.svelte";

test("最初はプロフィール入力を出し、鍵はまだ作らない", () => {
  const { body } = render(Page);
  expect(body).toContain("プロフィールを入力する");
  expect(body).toContain("外部へ送信されません");
  expect(body).toContain("ここではまだ公開されません");
  expect(body).not.toMatch(/(nsec|npub)1/);
});
