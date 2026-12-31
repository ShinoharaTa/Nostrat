import { render } from "svelte/server";
import { afterEach, expect, it, vi } from "vitest";
import type { RelayPublisher } from "$lib/nostr/publish";
import { DEFAULT_RELAYS } from "$lib/nostr/relays";
import { copyText } from "./browser";
import DoneStep from "./DoneStep.svelte";
import KeyStep from "./KeyStep.svelte";
import RelayStep from "./RelayStep.svelte";
import { Wizard } from "./wizard.svelte";

afterEach(() => vi.unstubAllGlobals());

function sameEvents(a: readonly unknown[], b: readonly unknown[]) {
  return a.length === b.length && a.every((event, i) => event === b[i]);
}

// 送信は必ずモックに置き換え、実際のリレーには接続しない。
function setup() {
  const publish = vi.fn<RelayPublisher["publish"]>().mockResolvedValue();
  const wizard = new Wizard({ publisher: { publish } });
  return { wizard, publish };
}
function atKeyStep() {
  const context = setup();
  context.wizard.input.name = "花";
  expect(context.wizard.submitProfile()).toBe(true);
  return context;
}
function readyToSend() {
  const context = atKeyStep();
  context.wizard.secretCopied();
  context.wizard.setConfirmed(true);
  return context;
}

it("入力エラーがある間は進まず、鍵も作らない", () => {
  const { wizard } = setup();
  wizard.input.website = "example.org";
  expect(wizard.submitProfile()).toBe(false);
  expect(wizard.errors).toMatchObject({
    name: expect.any(String),
    website: expect.any(String),
  });
  expect(wizard).toMatchObject({ step: 1, keys: null });
});

it("入力中に確かめ、手入力の途中の URL だけは欄を離れるまで待つ", () => {
  const { wizard } = setup();
  wizard.input.about = "nsec1abc";
  wizard.handleInput("about");
  expect(wizard.errors.about).toContain("nsec");
  expect(wizard.errors.name).toBeUndefined();
  wizard.input.about = "こんにちは";
  wizard.handleInput("about");
  expect(wizard.errors.about).toBeUndefined();
  wizard.input.name = "花";
  wizard.handleInput("name");
  expect(wizard.errors.name).toBeUndefined();
  wizard.input.name = "";
  wizard.handleInput("name");
  expect(wizard.errors.name).toContain("入力してください");

  wizard.input.website = "htt";
  wizard.handleInput("website");
  expect(wizard.errors.website).toBeUndefined();
  wizard.checkField("website");
  expect(wizard.errors.website).toContain("URL");
  wizard.input.website = "https://example.org";
  wizard.handleInput("website");
  expect(wizard.errors.website).toBeUndefined();
  wizard.input.website = "https://";
  wizard.handleInput("website");
  expect(wizard.errors.website).toContain("URL");
});

it("貼り付けた URL はすぐに確かめる", () => {
  const { wizard } = setup();
  wizard.input.website = "example.org";
  wizard.handleInput("website", true);
  expect(wizard.errors.website).toContain("URL");
});

it("保存操作と本人の確認が揃うまで送信しない", async () => {
  const { wizard, publish } = atKeyStep();
  wizard.setConfirmed(true);
  expect(wizard.confirmed).toBe(false);
  await wizard.send();
  wizard.fileSaveStarted("key.txt");
  expect(wizard.notice?.text).toContain("保存を開始しました");
  expect(wizard.canSend).toBe(false);
  await wizard.send();
  expect(publish).not.toHaveBeenCalled();
  wizard.setConfirmed(true);
  expect(wizard.canSend).toBe(true);
});

it("コピーやファイル保存に失敗しても、送信できるようにはしない", () => {
  const { wizard } = atKeyStep();
  for (const fail of ["secretCopyFailed", "fileSaveFailed"] as const) {
    wizard[fail]();
    wizard.setConfirmed(true);
    expect(wizard.notice?.kind).toBe("error");
    expect(wizard).toMatchObject({ saved: false, canSend: false });
  }
});

it("クリップボードの拒否と非対応を失敗として返す", async () => {
  const writeText = vi.fn().mockRejectedValueOnce(new Error("denied"));
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  expect(await copyText("x")).toBe(false);
  expect(await copyText("x")).toBe(true);
  vi.stubGlobal("navigator", {});
  expect(await copyText("x")).toBe(false);
});

it("プロフィールに戻って直しても、鍵と保存状態を保つ", () => {
  const { wizard } = readyToSend();
  const keys = wizard.keys;
  wizard.revealed = true;
  wizard.backToProfile();
  expect(wizard).toMatchObject({ step: 1, revealed: false });
  wizard.input.name = "月";
  wizard.submitProfile();
  expect(wizard.keys).toBe(keys);
  expect(wizard.profile?.name).toBe("月");
  expect(wizard.canSend).toBe(true);
});

it("送信前に作り直すと、保存・確認・表示の状態を戻す", () => {
  const { wizard } = readyToSend();
  const before = wizard.keys?.nsec;
  wizard.revealed = true;
  wizard.regenerateKeys();
  expect(wizard.keys?.nsec === before).toBe(false);
  expect(wizard).toMatchObject({
    saved: false,
    confirmed: false,
    revealed: false,
    canSend: false,
    profile: { name: "花" },
  });
});

it("送信中の連打と、送信開始後の作り直しや戻る操作を受け付けない", async () => {
  const { wizard, publish } = readyToSend();
  publish.mockRejectedValue(new Error());
  const keys = wizard.keys;
  const first = wizard.send();
  expect(wizard).toMatchObject({ step: 3, sending: true });
  expect(wizard.relays.every((r) => r.status === "sending")).toBe(true);
  await Promise.all([first, wizard.send(), wizard.retry()]);
  expect(publish).toHaveBeenCalledTimes(4);
  wizard.regenerateKeys();
  wizard.backToProfile();
  expect(wizard.keys).toBe(keys);
  expect(wizard.step).toBe(3);
});

it("一部失敗では同じイベントを未登録のリレーだけに再送し、揃ったら完了する", async () => {
  const { wizard, publish } = readyToSend();
  publish.mockRejectedValueOnce(new Error());
  await wizard.send();
  expect(wizard.step).toBe(3);
  expect(wizard.relays.map((r) => r.status)).toEqual([
    "failed",
    "succeeded",
    "succeeded",
    "succeeded",
  ]);
  const events = publish.mock.calls[0][1];
  publish.mockClear();
  const retry = wizard.retry();
  expect(wizard.relays.map((r) => r.status)).toEqual([
    "sending",
    "succeeded",
    "succeeded",
    "succeeded",
  ]);
  await retry;
  expect(publish).toHaveBeenCalledTimes(1);
  expect(publish.mock.calls[0][0]).toBe(DEFAULT_RELAYS[0]);
  expect(sameEvents(publish.mock.calls[0][1], events)).toBe(true);
  expect(wizard.step).toBe(4);
});

it("一部失敗のまま使い始めても、再送の画面に戻れる", async () => {
  const { wizard, publish } = readyToSend();
  publish.mockRejectedValueOnce(new Error());
  await wizard.send();
  wizard.finish();
  expect(wizard.step).toBe(4);
  wizard.backToResults();
  expect(wizard.step).toBe(3);
});

it("全件失敗では完了へ進めず、同じイベントを全件に再送できる", async () => {
  const { wizard, publish } = readyToSend();
  publish.mockRejectedValue(new Error());
  await wizard.send();
  wizard.finish();
  expect(wizard.step).toBe(3);
  expect(render(RelayStep, { props: { wizard } }).body).toContain(
    "保存した秘密鍵はそのまま使えます",
  );
  const events = publish.mock.calls[0][1];
  publish.mockReset().mockResolvedValue();
  await wizard.retry();
  expect(publish).toHaveBeenCalledTimes(4);
  expect(publish.mock.calls.every((call) => sameEvents(call[1], events))).toBe(
    true,
  );
  expect(wizard.step).toBe(4);
});

it("全件成功なら操作を挟まずに完了する", async () => {
  const { wizard } = readyToSend();
  await wizard.send();
  expect(wizard).toMatchObject({ step: 4, sending: false });
  const { body } = render(DoneStep, { props: { wizard } });
  expect(body.includes(wizard.keys!.npub)).toBe(true);
  expect(body.includes(wizard.keys!.nsec)).toBe(false);
});

it("鍵を作ってから完了画面に着くまで離脱を警告する", async () => {
  const { wizard, publish } = setup();
  expect(wizard.shouldWarnOnLeave).toBe(false);
  wizard.input.name = "花";
  wizard.submitProfile();
  expect(wizard.shouldWarnOnLeave).toBe(true);
  wizard.secretCopied();
  wizard.setConfirmed(true);
  publish.mockRejectedValueOnce(new Error());
  const first = wizard.send();
  expect(wizard.shouldWarnOnLeave).toBe(true);
  await first;
  expect(wizard).toMatchObject({ step: 3, shouldWarnOnLeave: true });
  expect(render(RelayStep, { props: { wizard } }).body).toContain(
    "もう一度ファイルで保存する",
  );
  await wizard.retry();
  expect(wizard).toMatchObject({ step: 4, shouldWarnOnLeave: false });
});

it("鍵を作り直したら、古い公開鍵のコピー結果を表示しない", () => {
  const { wizard } = atKeyStep();
  const html = () => render(KeyStep, { props: { wizard } }).body;
  const old = wizard.keys!.npub;
  wizard.publicKeyCopied(old, true);
  expect(html()).toContain("公開鍵をコピーしました");
  wizard.regenerateKeys();
  expect(html()).not.toContain("公開鍵をコピーしました");
  // 作り直す前に始めたコピーが、あとから終わった場合
  wizard.publicKeyCopied(old, true);
  expect(wizard.publicKeyNotice).toBeNull();
  wizard.publicKeyCopied(wizard.keys!.npub, true);
  expect(wizard.publicKeyNotice).toMatchObject({ ok: true });
});

it("応答なしや一部受理を、未登録と表示しない", async () => {
  const { wizard, publish } = readyToSend();
  const html = () => render(RelayStep, { props: { wizard } }).body;
  publish.mockImplementation(async (_url, events, _signal, _ms, report) => {
    for (const event of events) report(event, "sent");
    throw new Error();
  });
  await wizard.send();
  expect(html()).toContain("登録を確認できませんでした");
  expect(html()).toContain("すでに公開されている場合があります");
  expect(html()).toContain("確認できなかった 4 件に再送する");
  expect(html()).not.toMatch(/未登録|登録できませんでした/);
  wizard.finish();
  expect(wizard.step).toBe(3);

  publish.mockImplementation(async (url, events, _signal, _ms, report) => {
    if (url !== DEFAULT_RELAYS[0]) throw new Error();
    report(events[0], "accepted");
    throw new Error();
  });
  await wizard.retry();
  expect(wizard.relays.map((r) => r.status)).toEqual([
    "partial",
    "unknown",
    "unknown",
    "unknown",
  ]);
  expect(html()).toContain("一部の情報を送信済み");
  expect(html()).toContain("完了していない 4 件に再送する");
  expect(html()).not.toMatch(/未登録|登録できませんでした/);
  wizard.finish();
  expect(render(DoneStep, { props: { wizard } }).body).toContain(
    "一部の情報をリレーに送信しました",
  );
});

it("秘密鍵は表示を選ぶまで HTML に出さず、公開する項目は入力分だけ示す", () => {
  const { wizard } = atKeyStep();
  const html = () => render(KeyStep, { props: { wizard } }).body;
  expect(html().includes(wizard.keys!.nsec)).toBe(false);
  expect(html()).toContain("名前・公開鍵・登録先リレーの一覧");
  wizard.revealed = true;
  expect(html().includes(wizard.keys!.nsec)).toBe(true);
});
