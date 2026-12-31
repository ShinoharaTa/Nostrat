import { createAccountEvents } from "$lib/nostr/events";
import { generateKeys } from "$lib/nostr/keys";
import { publishEvents, retryFailedRelays } from "$lib/nostr/publish";
import { DEFAULT_RELAYS } from "$lib/nostr/relays";
import { validateProfile, type Profile } from "$lib/nostr/validation";

type PublishOptions = NonNullable<Parameters<typeof publishEvents>[1]>;
type Summary = Awaited<ReturnType<typeof publishEvents>>;
export type Field = keyof Profile;
export type RelayRow = {
  host: string;
  status: "sending" | "succeeded" | "failed";
  error?: string;
};

/** ウィザードの状態と遷移。DOM には触らず、秘密鍵はこのメモリ内だけに置く。 */
export class Wizard {
  step = $state<1 | 2 | 3 | 4>(1);

  input = $state<Required<Profile>>({
    name: "",
    displayName: "",
    about: "",
    website: "",
  });
  errors = $state.raw<Partial<Record<Field, string>>>({});
  profile = $state.raw<Profile | null>(null);

  keys = $state.raw<ReturnType<typeof generateKeys> | null>(null);
  revealed = $state(false);
  /** 秘密鍵のコピーかファイル保存が成功したか */
  saved = $state(false);
  /** 本人が「保存しました」にチェックしたか */
  confirmed = $state(false);
  notice = $state.raw<{ kind: "ok" | "error" | "info"; text: string } | null>(
    null,
  );

  sending = $state(false);
  summary = $state.raw<Summary | null>(null);
  // 再送でも同じ署名済みイベントを使うため、初回送信時に 1 回だけ作る。
  #events = $state.raw<ReturnType<typeof createAccountEvents> | null>(null);
  #options: PublishOptions;

  constructor(options: PublishOptions = {}) {
    this.#options = options;
  }

  get canSend() {
    return this.saved && this.confirmed && !this.#events;
  }

  /** 鍵を作ってから 1 件以上のリレーに登録できるまでと、送信中は離脱を警告する */
  get shouldWarnOnLeave() {
    return this.keys !== null && (this.sending || !this.summary?.anySucceeded);
  }

  get relays(): RelayRow[] {
    return DEFAULT_RELAYS.map((url, i) => {
      const host = url.replace("wss://", "");
      const result = this.summary?.results[i];
      if (result?.status === "succeeded") return { host, status: "succeeded" };
      if (this.sending || !result) return { host, status: "sending" };
      return { host, status: "failed", error: result.error };
    });
  }

  checkField(field: Field) {
    const result = validateProfile(this.input);
    this.errors = {
      ...this.errors,
      [field]: result.ok ? undefined : result.errors[field],
    };
  }

  /** 入力中は、表示済みのエラーの更新と、秘密鍵の誤貼り付けの検出だけを行う */
  handleInput(field: Field) {
    if (this.errors[field] || /nsec1/i.test(this.input[field]))
      this.checkField(field);
  }

  submitProfile() {
    if (this.step !== 1) return false;
    const result = validateProfile(this.input);
    this.errors = result.ok ? {} : result.errors;
    if (!result.ok) return false;
    this.profile = result.profile;
    // 戻って書き直しても、同じ鍵を使い続ける。
    this.keys ??= generateKeys();
    this.step = 2;
    return true;
  }

  backToProfile() {
    if (this.step !== 2) return;
    this.revealed = false;
    this.step = 1;
  }

  regenerateKeys() {
    // 一度でも送信を始めたら、外部に届いた登録は取り消せない。
    if (this.step !== 2 || this.#events) return;
    this.keys = generateKeys();
    this.revealed = false;
    this.saved = false;
    this.confirmed = false;
    this.notice = {
      kind: "info",
      text: "新しい鍵を作りました。もう一度保存してください。",
    };
  }

  secretCopied() {
    this.saved = true;
    this.notice = {
      kind: "ok",
      text: "秘密鍵をコピーしました。パスワード管理アプリなどに貼り付けてください。",
    };
  }

  secretCopyFailed() {
    this.notice = {
      kind: "error",
      text: "コピーできませんでした。「表示する」を押して秘密鍵を長押しし、全体を選んでコピーするか、「ファイルで保存」を使ってください。",
    };
  }

  fileSaved(filename: string) {
    this.saved = true;
    this.notice = {
      kind: "ok",
      text: `${filename} をダウンロードしました。ファイルを開けるか確かめてください。`,
    };
  }

  fileSaveFailed() {
    this.notice = {
      kind: "error",
      text: "ファイルを保存できませんでした。「コピー」を使ってください。",
    };
  }

  setConfirmed(value: boolean) {
    this.confirmed = this.saved && value;
  }

  async send() {
    if (this.step !== 2 || !this.canSend || !this.profile || !this.keys) return;
    const events = createAccountEvents(this.profile, this.keys.secretKey);
    this.#events = events;
    this.revealed = false;
    this.notice = null;
    this.step = 3;
    await this.#publish(() => publishEvents(events, this.#options));
  }

  async retry() {
    const events = this.#events;
    const previous = this.summary;
    if (this.step !== 3 || this.sending || !events || !previous) return;
    if (previous.allSucceeded) return;
    await this.#publish(() =>
      retryFailedRelays(events, previous, this.#options),
    );
  }

  async #publish(run: () => Promise<Summary>) {
    this.sending = true;
    try {
      this.summary = await run();
      if (this.summary.allSucceeded) this.step = 4;
    } finally {
      this.sending = false;
    }
  }

  /** 一部のリレーに失敗したまま使い始める */
  finish() {
    if (this.step === 3 && !this.sending && this.summary?.anySucceeded)
      this.step = 4;
  }

  backToResults() {
    if (this.step === 4 && !this.summary?.allSucceeded) this.step = 3;
  }
}
