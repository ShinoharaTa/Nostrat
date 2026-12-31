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

it("秘密鍵の誤貼り付けは入力中に知らせ、直すと消える", () => {
  const { wizard } = setup();
  wizard.handleInput("name");
  expect(wizard.errors.name).toBeUndefined();
  wizard.input.about = "nsec1abc";
  wizard.handleInput("about");
  expect(wizard.errors.about).toContain("nsec");
  expect(wizard.errors.name).toBeUndefined();
  wizard.input.about = "こんにちは";
  wizard.handleInput("about");
  expect(wizard.errors.about).toBeUndefined();
});

it("保存操作と本人の確認が揃うまで送信しない", async () => {
  const { wizard, publish } = atKeyStep();
  wizard.setConfirmed(true);
  expect(wizard.confirmed).toBe(false);
  await wizard.send();
  wizard.fileSaved("key.txt");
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
  expect(publish.mock.calls[0][1]).toBe(events);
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
  expect(publish.mock.calls.every((call) => call[1] === events)).toBe(true);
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

it("鍵を作ってから登録できるまでと、送信中は離脱を警告する", async () => {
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
  expect(wizard.shouldWarnOnLeave).toBe(false);
  const retry = wizard.retry();
  expect(wizard.shouldWarnOnLeave).toBe(true);
  await retry;
  expect(wizard.shouldWarnOnLeave).toBe(false);
});

it("秘密鍵は表示を選ぶまで HTML に出さず、公開する項目は入力分だけ示す", () => {
  const { wizard } = atKeyStep();
  const html = () => render(KeyStep, { props: { wizard } }).body;
  expect(html().includes(wizard.keys!.nsec)).toBe(false);
  expect(html()).toContain("名前・公開鍵・登録先リレーの一覧");
  wizard.revealed = true;
  expect(html().includes(wizard.keys!.nsec)).toBe(true);
});
