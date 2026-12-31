import { expect, it, vi, afterEach } from "vitest";
import { Relay } from "nostr-tools/relay";
import { createAccountEvents } from "./events";
import { generateKeys } from "./keys";
import { DEFAULT_RELAYS } from "./relays";
import {
  publishEvents,
  retryFailedRelays,
  type RelayPublisher,
} from "./publish";

const events = createAccountEvents({ name: "花" }, generateKeys().secretKey);
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("全リレーが全イベントを受け取ったら成功し、接続を閉じる", async () => {
  vi.spyOn(Relay.prototype, "connect").mockResolvedValue(undefined);
  const send = vi.spyOn(Relay.prototype, "publish").mockResolvedValue("");
  const close = vi.spyOn(Relay.prototype, "close");
  const summary = await publishEvents(events);
  expect(send).toHaveBeenCalledTimes(12);
  expect(close).toHaveBeenCalledTimes(4);
  expect(summary).toEqual({
    allSucceeded: true,
    anySucceeded: true,
    failedRelays: [],
    results: DEFAULT_RELAYS.map((url) => ({ url, status: "succeeded" })),
  });
});

it("一つでも拒否されたリレーは失敗とし、接続を閉じる", async () => {
  vi.spyOn(Relay.prototype, "connect").mockResolvedValue(undefined);
  vi.spyOn(Relay.prototype, "publish")
    .mockResolvedValue("")
    .mockRejectedValueOnce(new Error());
  const close = vi.spyOn(Relay.prototype, "close");
  expect((await publishEvents(events)).failedRelays).toEqual([
    DEFAULT_RELAYS[0],
  ]);
  expect(close).toHaveBeenCalledTimes(4);
});

it("失敗先だけに同じ署名済み配列を再送し、成功結果を引き継ぐ", async () => {
  const publish = vi
    .fn<RelayPublisher["publish"]>()
    .mockResolvedValue(undefined)
    .mockRejectedValueOnce(new Error());
  const publisher = { publish };
  const first = await publishEvents(events, { publisher });
  expect(first).toMatchObject({
    allSucceeded: false,
    anySucceeded: true,
    failedRelays: [DEFAULT_RELAYS[0]],
  });
  publish.mockClear();
  const second = await retryFailedRelays(events, first, { publisher });
  expect(publish).toHaveBeenCalledTimes(1);
  expect(publish.mock.calls[0][0]).toBe(DEFAULT_RELAYS[0]);
  expect(publish.mock.calls[0][1]).toBe(events);
  expect(second.results[1]).toBe(first.results[1]);
  expect(second).toMatchObject({ allSucceeded: true, failedRelays: [] });
});

it("全件失敗にも理由を付ける", async () => {
  const publisher = { publish: vi.fn().mockRejectedValue(new Error()) };
  const summary = await publishEvents(events, { publisher });
  expect(summary).toMatchObject({
    allSucceeded: false,
    anySucceeded: false,
    failedRelays: DEFAULT_RELAYS,
  });
  for (const result of summary.results)
    expect(result).toMatchObject({
      status: "failed",
      error: "リレーへの送信に失敗しました。時間をおいて再送してください。",
    });
});

it("応答しない送信先だけを中断する", async () => {
  vi.useFakeTimers();
  const publish = vi
    .fn<RelayPublisher["publish"]>()
    .mockResolvedValue(undefined)
    .mockImplementationOnce(() => new Promise(() => {}));
  const pending = publishEvents(events, {
    publisher: { publish },
    timeoutMs: 50,
  });
  await vi.advanceTimersByTimeAsync(50);
  const summary = await pending;
  expect(summary.failedRelays).toEqual([DEFAULT_RELAYS[0]]);
  expect(summary.results[0]).toMatchObject({
    error: expect.stringContaining("タイムアウト"),
  });
  expect(publish.mock.calls[0][2].aborted).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});

it("接続中に時間切れになっても閉じる", async () => {
  vi.useFakeTimers();
  vi.spyOn(Relay.prototype, "connect").mockImplementation(
    (opts) =>
      new Promise((_, reject) =>
        opts?.abort?.addEventListener("abort", () => reject(new Error())),
      ),
  );
  const close = vi.spyOn(Relay.prototype, "close");
  const pending = publishEvents(events, { timeoutMs: 50 });
  await vi.advanceTimersByTimeAsync(50);
  expect((await pending).anySucceeded).toBe(false);
  expect(close).toHaveBeenCalledTimes(4);
});

it("送信後に応答がなくても期限内に閉じる", async () => {
  vi.useFakeTimers();
  vi.spyOn(Relay.prototype, "connect").mockResolvedValue(undefined);
  vi.spyOn(Relay.prototype, "publish").mockImplementation(
    () => new Promise(() => {}),
  );
  const close = vi.spyOn(Relay.prototype, "close");
  const pending = publishEvents(events, { timeoutMs: 50 });
  await vi.advanceTimersByTimeAsync(50);
  expect((await pending).anySucceeded).toBe(false);
  expect(close).toHaveBeenCalledTimes(4);
});

it.each([6000, 11000])(
  "リレーの応答が %i ms 後なら外側の10秒を期限に判定する",
  async (delay) => {
    vi.useFakeTimers();
    vi.spyOn(Relay.prototype, "connect").mockResolvedValue(undefined);
    vi.spyOn(Relay.prototype, "publish").mockImplementation(function (
      this: Relay,
    ) {
      return new Promise<string>((resolve, reject) => {
        const timeout = this.publishTimeout;
        setTimeout(
          () =>
            delay < timeout
              ? resolve("")
              : reject(new Error("publish timed out")),
          Math.min(delay, timeout),
        );
      });
    });
    const pending = publishEvents(events);
    await vi.advanceTimersByTimeAsync(10000);
    const result = await pending;
    if (delay < 10000) expect(result.allSucceeded).toBe(true);
    else
      for (const relay of result.results)
        expect(relay).toMatchObject({
          status: "failed",
          error: "時間内にリレーから応答がありませんでした（タイムアウト）。",
        });
  },
);
