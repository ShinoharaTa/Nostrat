<script lang="ts">
  import RelayList from "./RelayList.svelte";
  import SaveAgain from "./SaveAgain.svelte";
  import type { Wizard } from "./wizard.svelte";

  let { wizard }: { wizard: Wizard } = $props();
  const rest = $derived(
    wizard.relays.filter((relay) => relay.status !== "succeeded"),
  );
  const succeeded = $derived(wizard.relays.length - rest.length);
  const unconfirmed = $derived(
    rest.some((relay) => relay.status === "unknown"),
  );
  const retryLabel = $derived(
    rest.every((relay) => relay.status === "unknown")
      ? `確認できなかった ${rest.length} 件に再送する`
      : rest.every((relay) => relay.status === "failed")
        ? `未登録の ${rest.length} 件に再送する`
        : `完了していない ${rest.length} 件に再送する`,
  );
</script>

{#if wizard.sending}
  <h1 tabindex="-1">リレーへ登録しています</h1>
  <p class="intro">終わるまで、このページを開いたままにしてください。</p>
{:else if wizard.summary?.anyAccepted}
  <h1 tabindex="-1">
    {succeeded
      ? `${wizard.relays.length} 件中 ${succeeded} 件に登録しました`
      : "一部の情報を送信しました"}
  </h1>
  <p class="intro">
    アカウントはこのまま使えます。{unconfirmed
      ? "確認できなかったリレーでも、すでに公開されている場合があります。"
      : ""}残りは、同じ鍵で再送できます。
  </p>
{:else if unconfirmed}
  <h1 tabindex="-1">登録を確認できませんでした</h1>
  <p class="intro">
    すでに公開されている場合があります。通信の状態を確かめてから、再送してください。保存した秘密鍵はそのまま使えます。
  </p>
{:else}
  <h1 tabindex="-1">どのリレーにも登録できませんでした</h1>
  <p class="intro">
    通信の状態を確かめてから、再送してください。保存した秘密鍵はそのまま使えます。
  </p>
{/if}

<RelayList relays={wizard.relays} />

<div class="actions">
  {#if wizard.sending}
    <button class="button primary" type="button" disabled>送信中…</button>
  {:else if wizard.summary?.anyAccepted}
    <button class="button primary" type="button" onclick={() => wizard.finish()}
      >このまま使い始める</button
    >
    <button class="button" type="button" onclick={() => wizard.retry()}
      >{retryLabel}</button
    >
  {:else}
    <button class="button primary" type="button" onclick={() => wizard.retry()}
      >{retryLabel}</button
    >
  {/if}
</div>

{#if !wizard.sending}
  <SaveAgain {wizard} />
{/if}
