<script lang="ts">
  import RelayList from "./RelayList.svelte";
  import SaveAgain from "./SaveAgain.svelte";
  import type { Wizard } from "./wizard.svelte";

  let { wizard }: { wizard: Wizard } = $props();
  const total = $derived(wizard.relays.length);
  const failed = $derived(wizard.summary?.failedRelays.length ?? 0);
</script>

{#if wizard.sending}
  <h1 tabindex="-1">リレーへ登録しています</h1>
  <p class="intro">終わるまで、このページを開いたままにしてください。</p>
{:else if wizard.summary?.anySucceeded}
  <h1 tabindex="-1">{total} 件中 {total - failed} 件に登録しました</h1>
  <p class="intro">
    アカウントはこのまま使えます。未登録のリレーには、同じ鍵で再送できます。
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
  {:else if wizard.summary?.anySucceeded}
    <button class="button primary" type="button" onclick={() => wizard.finish()}
      >このまま使い始める</button
    >
    <button class="button" type="button" onclick={() => wizard.retry()}
      >未登録の {failed} 件に再送する</button
    >
  {:else}
    <button class="button primary" type="button" onclick={() => wizard.retry()}
      >同じ鍵で再送する</button
    >
  {/if}
</div>

{#if !wizard.sending && !wizard.summary?.anySucceeded}
  <SaveAgain {wizard} />
{/if}
