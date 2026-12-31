import { Relay } from "nostr-tools/relay";
import type { VerifiedEvent } from "nostr-tools/pure";
import { DEFAULT_RELAYS } from "./relays";

type Events = readonly VerifiedEvent[];
/** 1 イベントの状態。sent は、送ったが受理も拒否も確認できていないことを表す。 */
type EventState = "unsent" | "rejected" | "sent" | "accepted";
export type Report = (
  event: VerifiedEvent,
  state: Exclude<EventState, "unsent">,
) => void;
export interface RelayPublisher {
  /** 全イベントの受理を確認できたら完了し、それ以外は report で伝えて失敗させる。 */
  publish(
    url: string,
    events: Events,
    signal: AbortSignal,
    timeoutMs: number,
    report: Report,
  ): Promise<void>;
}

const defaultPublisher: RelayPublisher = {
  async publish(url, events, signal, timeoutMs, report) {
    const relay = new Relay(url, { enableReconnect: false });
    const close = () => relay.close();
    signal.addEventListener("abort", close, { once: true });
    try {
      await relay.connect({ abort: signal });
      signal.throwIfAborted();
      // 接続を含む外側の期限を必ず先に適用し、期限切れを拒否と取り違えない。
      relay.publishTimeout = timeoutMs + 1000;
      const accepted = await Promise.all(
        events.map(async (event) => {
          report(event, "sent");
          try {
            await relay.publish(event);
          } catch (error) {
            // 切断や中断による失敗は、届いたかどうかを確認できない。
            if (signal.aborted || !relay.connected) return false;
            // 再送時に「受信済み」を失敗として返すリレーもある。
            if (!/^duplicate:/.test((error as Error)?.message)) {
              report(event, "rejected");
              return false;
            }
          }
          report(event, "accepted");
          return true;
        }),
      );
      if (accepted.includes(false)) throw new Error("incomplete");
    } finally {
      signal.removeEventListener("abort", close);
      if (!signal.aborted) close();
    }
  },
};

/**
 * - succeeded: 全イベントの受理を確認
 * - partial: 一部のイベントだけ受理を確認
 * - unknown: 送信したが、受理されたかを確認できない
 * - failed: 接続できず未送信、または全イベントを拒否
 */
export type RelayResult = {
  url: string;
  status: "succeeded" | "partial" | "unknown" | "failed";
  error?: string;
  /** events と同じ並びの、イベントごとの状態 */
  states: readonly EventState[];
};
interface Options {
  publisher?: RelayPublisher;
  timeoutMs?: number;
}

function toResult(
  url: string,
  states: readonly EventState[],
  timedOut: boolean,
): RelayResult {
  if (states.every((state) => state === "accepted"))
    return { url, status: "succeeded", states };
  const unconfirmed = states.includes("sent");
  if (states.includes("accepted"))
    return {
      url,
      status: "partial",
      states,
      error: unconfirmed
        ? "一部の情報は受け付けられましたが、残りは確認できませんでした。"
        : "一部の情報は受け付けられましたが、残りは受け付けられませんでした。",
    };
  if (unconfirmed)
    return {
      url,
      status: "unknown",
      states,
      error: timedOut
        ? "時間内にリレーから応答がありませんでした（タイムアウト）。"
        : "送信しましたが、リレーの応答を確認できませんでした。",
    };
  return {
    url,
    status: "failed",
    states,
    error: timedOut
      ? "時間内にリレーへ接続できませんでした（タイムアウト）。"
      : states.includes("rejected")
        ? "リレーに受け付けられませんでした。時間をおいて再送してください。"
        : "リレーへの送信に失敗しました。時間をおいて再送してください。",
  };
}

async function publishOne(
  url: string,
  events: Events,
  { publisher = defaultPublisher, timeoutMs = 10000 }: Options,
  previous: readonly EventState[] = events.map(() => "unsent"),
): Promise<RelayResult> {
  const states = [...previous];
  // 前回届いた可能性のあるイベントを、今回の失敗で「未登録」に戻さない。
  const report = (event: VerifiedEvent, state: EventState) => {
    const i = events.indexOf(event);
    if (state === "accepted" || previous[i] !== "sent") states[i] = state;
  };
  const targets = events.filter((_, i) => previous[i] !== "accepted");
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
      publisher.publish(url, targets, controller.signal, timeoutMs, report),
      deadline,
    ]);
    for (const event of targets) report(event, "accepted");
  } catch {
    // 結果は states から判定する。
  } finally {
    clearTimeout(timer);
  }
  return toResult(url, [...states], controller.signal.aborted);
}

function summarize(results: RelayResult[]) {
  const incompleteRelays = results
    .filter((r) => r.status !== "succeeded")
    .map((r) => r.url);
  return {
    results,
    incompleteRelays,
    allSucceeded: incompleteRelays.length === 0,
    /** 1 件でも、情報の受理を確認できたリレーがあるか */
    anyAccepted: results.some(
      (r) => r.status === "succeeded" || r.status === "partial",
    ),
  };
}

export async function publishEvents(events: Events, options: Options = {}) {
  return summarize(
    await Promise.all(
      DEFAULT_RELAYS.map((url) => publishOne(url, events, options)),
    ),
  );
}

/** 全イベントの受理を確認できていないリレーに、受理されていないイベントだけを再送する。 */
export async function retryFailedRelays(
  events: Events,
  previous: ReturnType<typeof summarize>,
  options: Options = {},
) {
  return summarize(
    await Promise.all(
      previous.results.map((result) =>
        result.status === "succeeded"
          ? result
          : publishOne(result.url, events, options, result.states),
      ),
    ),
  );
}
