<script lang="ts">
  import type { RelayRow } from "./wizard.svelte";

  let { relays }: { relays: RelayRow[] } = $props();
  const labels = {
    sending: "送信中…",
    succeeded: "登録済み",
    failed: "失敗",
  };
</script>

<ul class="relays">
  {#each relays as relay (relay.host)}
    <li>
      <span>{relay.host}</span>
      <span class="status {relay.status}">{labels[relay.status]}</span>
      {#if relay.error}<span class="reason">{relay.error}</span>{/if}
    </li>
  {/each}
</ul>
