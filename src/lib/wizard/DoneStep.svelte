<script lang="ts">
  import PublicKey from "./PublicKey.svelte";
  import RelayList from "./RelayList.svelte";
  import SaveAgain from "./SaveAgain.svelte";
  import type { Wizard } from "./wizard.svelte";

  let { wizard }: { wizard: Wizard } = $props();
  const failed = $derived(wizard.summary?.failedRelays.length ?? 0);
</script>

<h1 tabindex="-1">アカウントができました</h1>
<p class="intro">
  クライアント（投稿を読み書きするアプリ）を開き、保存した秘密鍵（nsec）でログインします。
</p>
<div class="actions">
  <a
    class="button primary"
    href="https://nostter.app/"
    target="_blank"
    rel="noopener noreferrer">nostter を開く</a
  >
</div>
<p class="help">nostter は、ブラウザで使える日本語のクライアントです。</p>
<ul class="links">
  <li>
    <a href="https://lumilumi.app/" target="_blank" rel="noopener noreferrer"
      ><b>Lumilumi</b><span>ブラウザで使える、別の日本語クライアント</span></a
    >
  </li>
  <li>
    <a
      href="https://welcome.nostr-jp.org/"
      target="_blank"
      rel="noopener noreferrer"
      ><b>welcome-nostr</b><span
        >Nostr の使い方を日本語で説明しているサイト</span
      ></a
    >
  </li>
</ul>

<div class="account">
  <p class="account-name">
    {wizard.profile?.displayName ?? wizard.profile?.name}
  </p>
  <p class="help">@{wizard.profile?.name}</p>
</div>
<PublicKey npub={wizard.keys!.npub} />

<SaveAgain {wizard} />

<div class="after">
  <h2>
    {failed
      ? `${wizard.relays.length} 件中 ${wizard.relays.length - failed} 件のリレーに登録しました`
      : `${wizard.relays.length} 件すべてのリレーに登録しました`}
  </h2>
  <RelayList relays={wizard.relays} />
  {#if failed}
    <button
      class="text-button"
      type="button"
      onclick={() => wizard.backToResults()}>再送の画面に戻る</button
    >
  {/if}
</div>
