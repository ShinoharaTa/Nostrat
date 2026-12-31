<script lang="ts">
  import { copyText, downloadBackup } from "./browser";
  import PublicKey from "./PublicKey.svelte";
  import type { Wizard } from "./wizard.svelte";

  let { wizard }: { wizard: Wizard } = $props();
  let heading: HTMLHeadingElement;
  let dialog: HTMLDialogElement;
  let copyButton: HTMLButtonElement;
  let checkbox: HTMLInputElement;
  let warned = $state(false);

  const keys = $derived(wizard.keys!);
  // 実際に送る項目だけを並べる
  const published = $derived(
    [
      "名前",
      wizard.profile?.displayName && "表示名",
      wizard.profile?.about && "自己紹介",
      wizard.profile?.website && "Web サイト",
      "公開鍵",
      "登録先リレーの一覧",
    ]
      .filter(Boolean)
      .join("・"),
  );

  async function copy() {
    const target = keys;
    const ok = await copyText(target.nsec);
    // 許可を待つ間に鍵が変わったら、古い鍵の結果は使わない。
    if (wizard.keys !== target) return;
    if (ok) wizard.secretCopied();
    else wizard.secretCopyFailed();
  }

  // 手で選んでコピーした場合も、秘密鍵の全体が含まれるときだけ保存操作とみなす。
  function manualCopy() {
    if (getSelection()?.toString().includes(keys.nsec))
      wizard.secretCopiedByHand();
  }

  function save() {
    try {
      wizard.fileSaveStarted(downloadBackup(keys));
    } catch {
      wizard.fileSaveFailed();
    }
  }

  function send() {
    if (wizard.canSend) return void wizard.send();
    warned = true;
    (wizard.saved ? checkbox : copyButton).focus();
  }

  function regenerate() {
    dialog.close();
    wizard.regenerateKeys();
    warned = false;
    scrollTo(0, 0);
    heading.focus({ preventScroll: true });
  }
</script>

<h1 tabindex="-1" bind:this={heading}>秘密鍵を保存する</h1>
<p class="intro">
  ログインに使う、パスワードのような文字列です。なくすと再発行できず、このアカウントに入れなくなります。
</p>

<div class="secret">
  <div class="secret-body">
    <div class="line">
      <h2>秘密鍵（nsec・人に見せない）</h2>
      <button
        class="text-button"
        type="button"
        onclick={() => (wizard.revealed = !wizard.revealed)}
      >
        {wizard.revealed ? "隠す" : "表示する"}<span class="visually-hidden"
          >（秘密鍵）</span
        >
      </button>
    </div>
    {#if wizard.revealed}
      <p class="key" oncopy={manualCopy}>{keys.nsec}</p>
    {:else}
      <p class="key">
        <span aria-hidden="true">nsec1{"•".repeat(58)}</span><span
          class="visually-hidden">秘密鍵は隠れています</span
        >
      </p>
    {/if}
    <div class="pair">
      <button class="button" type="button" bind:this={copyButton} onclick={copy}
        >コピー<span class="visually-hidden">（秘密鍵）</span></button
      >
      <button class="button" type="button" onclick={save}>ファイルで保存</button
      >
    </div>
    <p
      class={[
        "notice",
        {
          ng: wizard.notice?.kind === "error",
          info: wizard.notice?.kind === "info",
        },
      ]}
      role="status"
    >
      {wizard.notice?.text}
    </p>
    <p class="help">
      このページを閉じると、秘密鍵はもう表示できません。自分だけが見られる場所に保存してください。
    </p>
  </div>
  <label class={["confirm", { off: !wizard.saved }]}>
    <input
      type="checkbox"
      bind:this={checkbox}
      disabled={!wizard.saved}
      bind:checked={() => wizard.confirmed, (v) => wizard.setConfirmed(v)}
    />
    <span>秘密鍵を保存しました</span>
  </label>
</div>

<dl class="published">
  <dt>公開される項目</dt>
  <dd>{published}</dd>
  <dt>送信先（国内の 4 つのリレー）</dt>
  <dd>{wizard.relays.map((relay) => relay.host).join("、")}</dd>
</dl>
<p class="help">
  リレーは、プロフィールや投稿を預かって配るサーバーです。登録すると、上の項目をだれでも見られるようになります。
</p>
<p class={["gate", { ng: warned && !wizard.canSend }]} id="gate" role="status">
  {#if !wizard.saved}
    秘密鍵をコピーするかファイルで保存すると、チェックを入れられます。
  {:else if !wizard.confirmed}
    保存できたことを確かめて、「秘密鍵を保存しました」にチェックを入れてください。
  {/if}
</p>
<button
  class="button primary"
  type="button"
  aria-disabled={!wizard.canSend}
  aria-describedby="gate"
  onclick={send}>リレーへ登録する</button
>

<div class="after">
  <PublicKey {wizard} />
</div>
<div class="line">
  <button
    class="text-button"
    type="button"
    onclick={() => wizard.backToProfile()}>プロフィールに戻る</button
  >
  <button
    class="text-button danger"
    type="button"
    onclick={() => dialog.showModal()}>鍵を作り直す</button
  >
</div>

<dialog bind:this={dialog} aria-labelledby="dialog-title">
  <h2 id="dialog-title">鍵を作り直しますか？</h2>
  <p>
    {wizard.saved
      ? "今の鍵はこのページから消えます。コピーや保存をした鍵は使わず、新しい鍵を保存し直してください。"
      : "今の鍵は消えて、元に戻せません。"}プロフィールはそのまま残ります。
  </p>
  <button
    class="button primary"
    type="button"
    autofocus
    onclick={() => dialog.close()}>今の鍵を使う</button
  >
  <button class="button danger" type="button" onclick={regenerate}
    >作り直す</button
  >
</dialog>
