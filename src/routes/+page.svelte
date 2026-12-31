<script lang="ts">
  import DoneStep from "$lib/wizard/DoneStep.svelte";
  import KeyStep from "$lib/wizard/KeyStep.svelte";
  import ProfileStep from "$lib/wizard/ProfileStep.svelte";
  import RelayStep from "$lib/wizard/RelayStep.svelte";
  import { Wizard } from "$lib/wizard/wizard.svelte";

  const title = "Nostrat - Nostr アカウント作成";
  const description =
    "Nostr のアカウントを作成できます。プロフィールの入力から秘密鍵の保存、リレーへの登録までを日本語で案内します。";
  const image = "https://nostrat.shino3.net/ogp.png";

  const wizard = new Wizard();
  const steps = ["プロフィール", "鍵の保存", "登録", "完了"];
  const view = $derived(`${wizard.step}:${wizard.sending}`);
  let main: HTMLElement;
  let shown = "1:false";

  // 画面が切り替わったら先頭に戻し、見出しを読み上げられるようにする。
  $effect(() => {
    if (view === shown) return;
    shown = view;
    scrollTo(0, 0);
    main.querySelector("h1")?.focus({ preventScroll: true });
  });

  function beforeUnload(event: BeforeUnloadEvent) {
    if (wizard.shouldWarnOnLeave) event.preventDefault();
  }
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={description} />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Nostrat" />
  <meta property="og:title" content={title} />
  <meta property="og:description" content={description} />
  <meta property="og:url" content="https://nostrat.shino3.net/" />
  <meta property="og:image" content={image} />
  <meta
    property="og:image:alt"
    content="Nostrat のロゴと「Nostr のアカウントを作る」の文字"
  />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:locale" content="ja_JP" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content={title} />
  <meta name="twitter:description" content={description} />
  <meta name="twitter:image" content={image} />
</svelte:head>

<svelte:window onbeforeunload={beforeUnload} />

<div class="app">
  <header class="brand"><b>Nostrat</b>Nostr アカウント作成</header>
  <ol class="steps" aria-label="手順">
    {#each steps as label, i (label)}
      <li
        class={{ done: i + 1 < wizard.step }}
        aria-current={i + 1 === wizard.step ? "step" : undefined}
      >
        <span>{i + 1}</span>
        {label}
      </li>
    {/each}
  </ol>
  <main bind:this={main}>
    <noscript>
      <p class="error">
        アカウントの作成には JavaScript
        が必要です。ブラウザの設定で有効にしてください。
      </p>
    </noscript>
    {#if wizard.step === 1}
      <ProfileStep {wizard} />
    {:else if wizard.step === 2}
      <KeyStep {wizard} />
    {:else if wizard.step === 3}
      <RelayStep {wizard} />
    {:else}
      <DoneStep {wizard} />
    {/if}
  </main>
</div>
