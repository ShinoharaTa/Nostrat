<script lang="ts">
  import { downloadBackup } from "./browser";
  import type { Wizard } from "./wizard.svelte";

  let { wizard }: { wizard: Wizard } = $props();

  function save() {
    try {
      wizard.fileSaveStarted(downloadBackup(wizard.keys!));
    } catch {
      wizard.fileSaveFailed();
    }
  }
</script>

<div class="after">
  <p>このページを閉じると、秘密鍵はもう表示できません。</p>
  <button class="text-button" type="button" onclick={save}
    >秘密鍵をもう一度ファイルで保存する</button
  >
  <p class={["notice", wizard.notice?.kind === "error" && "ng"]} role="status">
    {wizard.notice?.text}
  </p>
</div>
