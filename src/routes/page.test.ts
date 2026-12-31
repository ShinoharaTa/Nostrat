import { render } from "svelte/server";
import { expect, test } from "vitest";
import Page from "./+page.svelte";

test("トップページに見出しと準備中の案内が出る", () => {
  const { body } = render(Page);
  expect(body).toContain("はじめよう！ Nostr");
  expect(body).toContain("準備中");
});
