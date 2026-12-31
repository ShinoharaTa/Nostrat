import { Relay } from "nostr-tools/relay";
import type { VerifiedEvent } from "nostr-tools/pure";
import { DEFAULT_RELAYS } from "./relays";

type Events = readonly VerifiedEvent[];
export interface RelayPublisher {
  publish(
    url: string,
    events: Events,
    signal: AbortSignal,
    timeoutMs: number,
  ): Promise<void>;
}

const defaultPublisher: RelayPublisher = {
  async publish(url, events, signal, timeoutMs) {
    const relay = new Relay(url, { enableReconnect: false });
    const close = () => relay.close();
    signal.addEventListener("abort", close, { once: true });
    try {
      await relay.connect({ abort: signal });
      signal.throwIfAborted();
      // 接続を含む外側の期限を先に適用する。
      relay.publishTimeout = Math.max(timeoutMs, 1000);
      await Promise.all(events.map((event) => relay.publish(event)));
    } finally {
      signal.removeEventListener("abort", close);
      if (!signal.aborted) close();
    }
  },
};

export type RelayResult =
  | { url: string; status: "succeeded" }
  | { url: string; status: "failed"; error: string };
interface Options {
  publisher?: RelayPublisher;
  timeoutMs?: number;
}

async function publishOne(
  url: string,
  events: Events,
  { publisher = defaultPublisher, timeoutMs = 10000 }: Options,
): Promise<RelayResult> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error("timeout"));
      controller.abort();
    }, timeoutMs);
  });
  try {
    await Promise.race([
      publisher.publish(url, events, controller.signal, timeoutMs),
      deadline,
    ]);
    return { url, status: "succeeded" };
  } catch {
    return {
      url,
      status: "failed",
      error: controller.signal.aborted
        ? "時間内にリレーから応答がありませんでした（タイムアウト）。"
        : "リレーへの送信に失敗しました。時間をおいて再送してください。",
    };
  } finally {
    clearTimeout(timer);
  }
}

function summarize(results: RelayResult[]) {
  const failedRelays = results
    .filter((r) => r.status === "failed")
    .map((r) => r.url);
  return {
    results,
    failedRelays,
    allSucceeded: failedRelays.length === 0,
    anySucceeded: failedRelays.length < results.length,
  };
}

export async function publishEvents(events: Events, options: Options = {}) {
  return summarize(
    await Promise.all(
      DEFAULT_RELAYS.map((url) => publishOne(url, events, options)),
    ),
  );
}

export async function retryFailedRelays(
  events: Events,
  previous: ReturnType<typeof summarize>,
  options: Options = {},
) {
  return summarize(
    await Promise.all(
      previous.results.map((result) =>
        result.status === "failed"
          ? publishOne(result.url, events, options)
          : result,
      ),
    ),
  );
}
