<script lang="ts">
  import { copyText } from "./browser";

  let { npub }: { npub: string } = $props();
  let message = $state<{ ok: boolean; text: string } | null>(null);

  async function copy() {
    const ok = await copyText(npub);
    message = {
      ok,
      text: ok
        ? "公開鍵をコピーしました。"
        : "コピーできませんでした。公開鍵を長押しし、全体を選んでコピーしてください。",
    };
  }
</script>

<div class="line">
  <h2>公開鍵（npub・人に教えてよい）</h2>
  <button class="text-button" type="button" onclick={copy}>
    コピー<span class="visually-hidden">（公開鍵）</span>
  </button>
</div>
<p class="help">アカウントの ID です。</p>
<p class="key">{npub}</p>
<p class={["notice", message?.ok === false && "ng"]} role="status">
  {message?.text}
</p>
