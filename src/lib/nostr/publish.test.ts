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
function expectSame(actual: readonly unknown[], expected: readonly unknown[]) {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((event, i) => expect(event).toBe(expected[i]));
}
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
    anyAccepted: true,
    incompleteRelays: [],
    results: DEFAULT_RELAYS.map((url) => ({
      url,
      status: "succeeded",
      states: ["accepted", "accepted", "accepted"],
    })),
  });
});

it("一つでも拒否されたリレーは未完了とし、接続を閉じる", async () => {
  vi.spyOn(Relay.prototype, "connect").mockResolvedValue(undefined);
  vi.spyOn(Relay.prototype, "publish")
    .mockResolvedValue("")
    .mockRejectedValueOnce(new Error());
  const close = vi.spyOn(Relay.prototype, "close");
  expect((await publishEvents(events)).incompleteRelays).toEqual([
    DEFAULT_RELAYS[0],
  ]);
  expect(close).toHaveBeenCalledTimes(4);
});

it("失敗先だけに同じ署名済みイベントを再送し、成功結果を引き継ぐ", async () => {
  const publish = vi
    .fn<RelayPublisher["publish"]>()
    .mockResolvedValue(undefined)
    .mockRejectedValueOnce(new Error());
  const publisher = { publish };
  const first = await publishEvents(events, { publisher });
  expect(first).toMatchObject({
    allSucceeded: false,
    anyAccepted: true,
    incompleteRelays: [DEFAULT_RELAYS[0]],
  });
  publish.mockClear();
  const second = await retryFailedRelays(events, first, { publisher });
  expect(publish).toHaveBeenCalledTimes(1);
  expect(publish.mock.calls[0][0]).toBe(DEFAULT_RELAYS[0]);
  expectSame(publish.mock.calls[0][1], events);
  expect(second.results[1]).toBe(first.results[1]);
  expect(second).toMatchObject({ allSucceeded: true, incompleteRelays: [] });
});

it("全件失敗にも理由を付ける", async () => {
  const publisher = { publish: vi.fn().mockRejectedValue(new Error()) };
  const summary = await publishEvents(events, { publisher });
  expect(summary).toMatchObject({
    allSucceeded: false,
    anyAccepted: false,
    incompleteRelays: DEFAULT_RELAYS,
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
  expect(summary.incompleteRelays).toEqual([DEFAULT_RELAYS[0]]);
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
  expect((await pending).anyAccepted).toBe(false);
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
  expect((await pending).anyAccepted).toBe(false);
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
          status: "unknown",
          error: "時間内にリレーから応答がありませんでした（タイムアウト）。",
        });
  },
);

// リレーごとの応答を決めて、実際の Relay の送信処理を通す。null は応答なし。
type Reply = "ok" | "blocked" | "duplicate" | "close" | null;
function mockRelays(replies: Record<string, Reply[] | "offline">) {
  vi.useFakeTimers();
  const sent: [string, number][] = [];
  const connected = new WeakSet<Relay>();
  vi.spyOn(Relay.prototype, "connected", "get").mockImplementation(function (
    this: Relay,
  ) {
    return connected.has(this);
  });
  const reply = (relay: Relay) => replies[relay.url.replace(/\/$/, "")] ?? [];
  vi.spyOn(Relay.prototype, "connect").mockImplementation(async function (
    this: Relay,
  ) {
    if (reply(this) === "offline") throw new Error("connection failed");
    connected.add(this);
  });
  vi.spyOn(Relay.prototype, "publish").mockImplementation(function (
    this: Relay,
    event,
  ) {
    sent.push([this.url.replace(/\/$/, ""), event.kind]);
    const result = reply(this)[[0, 10002, 3].indexOf(event.kind)];
    if (result === null) return new Promise(() => {});
    if (result === "ok") return Promise.resolve("");
    if (result === "close") connected.delete(this);
    return Promise.reject(new Error(result + ": mock"));
  });
  return sent;
}
const [A, B, C, D] = DEFAULT_RELAYS;

it("受理・一部受理・応答なし・拒否・切断を区別し、未受理のイベントだけを再送する", async () => {
  const replies: Record<string, Reply[] | "offline"> = {
    [A]: ["ok", "ok", "blocked"],
    [B]: [null, null, null],
    [C]: ["blocked", "blocked", "blocked"],
    [D]: ["close", "close", "close"],
  };
  const sent = mockRelays(replies);
  const pending = publishEvents(events);
  await vi.advanceTimersByTimeAsync(10000);
  const first = await pending;
  expect(first.results.map((r) => r.status)).toEqual([
    "partial",
    "unknown",
    "failed",
    "unknown",
  ]);
  expect(first).toMatchObject({ allSucceeded: false, anyAccepted: true });
  expect(first.results[1].error).toContain("タイムアウト");
  expect(first.results[2].error).toContain("受け付けられませんでした");

  sent.length = 0;
  // 再送で接続できなくても、前回届いた可能性は残す。
  replies[A] = replies[B] = replies[C] = "offline";
  replies[D] = ["duplicate", "ok", "ok"];
  const second = await retryFailedRelays(events, first);
  expect(second.results.map((r) => r.status)).toEqual([
    "partial",
    "unknown",
    "failed",
    "succeeded",
  ]);

  sent.length = 0;
  replies[A] = replies[B] = replies[C] = ["ok", "ok", "ok"];
  expect((await retryFailedRelays(events, second)).allSucceeded).toBe(true);
  expect(sent.filter(([url]) => url === A)).toEqual([[A, 3]]);
  expect(sent.filter(([url]) => url === B)).toHaveLength(3);
  expect(sent.filter(([url]) => url === D)).toHaveLength(0);
});

it("期限までに一部だけ受理されたリレーは、一部受理とする", async () => {
  vi.useFakeTimers();
  const publisher: RelayPublisher = {
    publish: (_url, targets, _signal, _timeoutMs, report) => {
      for (const event of targets) report(event, "sent");
      report(targets[0], "accepted");
      return new Promise(() => {});
    },
  };
  const pending = publishEvents(events, { publisher, timeoutMs: 50 });
  await vi.advanceTimersByTimeAsync(50);
  for (const result of (await pending).results)
    expect(result).toMatchObject({
      status: "partial",
      error: expect.stringContaining("確認できませんでした"),
    });
});

it("接続できないまま期限が来たら、未送信なので失敗とする", async () => {
  vi.useFakeTimers();
  vi.spyOn(Relay.prototype, "connect").mockImplementation(
    () => new Promise(() => {}),
  );
  const pending = publishEvents(events, { timeoutMs: 50 });
  await vi.advanceTimersByTimeAsync(50);
  for (const result of (await pending).results)
    expect(result).toMatchObject({
      status: "failed",
      error: expect.stringContaining("接続できませんでした"),
    });
});
