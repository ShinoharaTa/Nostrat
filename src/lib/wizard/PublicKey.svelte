<script lang="ts">
  import { copyText } from "./browser";
  import type { Wizard } from "./wizard.svelte";

  let { wizard }: { wizard: Wizard } = $props();

  async function copy() {
    const { npub } = wizard.keys!;
    wizard.publicKeyCopied(npub, await copyText(npub));
  }
</script>

<div class="line">
  <h2>公開鍵（npub・人に教えてよい）</h2>
  <button class="text-button" type="button" onclick={copy}>
    コピー<span class="visually-hidden">（公開鍵）</span>
  </button>
</div>
<p class="help">アカウントの ID です。</p>
<p class="key">{wizard.keys?.npub}</p>
<p
  class={["notice", wizard.publicKeyNotice?.ok === false && "ng"]}
  role="status"
>
  {wizard.publicKeyNotice?.text}
</p>
