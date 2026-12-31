<script lang="ts">
  import { tick } from "svelte";
  import type { Field, Wizard } from "./wizard.svelte";

  let { wizard }: { wizard: Wizard } = $props();
  let form: HTMLFormElement;

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (wizard.submitProfile()) return;
    await tick();
    form.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }

  function input(event: Event, field: Field) {
    const type = (event as InputEvent).inputType ?? "";
    wizard.handleInput(field, type.startsWith("insertFrom"));
  }

  function blur(field: Field) {
    if (wizard.input[field]) wizard.checkField(field);
  }
</script>

{#snippet error(field: Field)}
  <p class="error" id="{field}-error" role="alert">{wizard.errors[field]}</p>
{/snippet}

<h1 tabindex="-1">プロフィールを入力する</h1>
<p class="intro">
  秘密鍵はこの端末の中だけで作られ、外部へ送信されません。入力したプロフィールも、ここではまだ公開されません。
</p>
<form bind:this={form} onsubmit={submit} novalidate>
  <div class="field">
    <label for="name">名前 <small class="required">必須</small></label>
    <p class="help" id="name-help">
      @
      のあとに付く名前です。ほかの人と同じ名前でもかまいません。仮の名前でもあとで変更できます。
    </p>
    <input
      id="name"
      bind:value={wizard.input.name}
      oninput={(event) => input(event, "name")}
      onblur={() => blur("name")}
      required
      autocomplete="off"
      autocapitalize="none"
      autocorrect="off"
      spellcheck="false"
      enterkeyhint="next"
      aria-invalid={!!wizard.errors.name}
      aria-describedby="name-help name-error"
    />
    {@render error("name")}
  </div>
  <div class="field">
    <label for="displayName">表示名 <small>任意</small></label>
    <input
      id="displayName"
      bind:value={wizard.input.displayName}
      oninput={(event) => input(event, "displayName")}
      onblur={() => blur("displayName")}
      autocomplete="nickname"
      enterkeyhint="next"
      aria-invalid={!!wizard.errors.displayName}
      aria-describedby="displayName-error"
    />
    {@render error("displayName")}
  </div>
  <div class="field">
    <label for="about">自己紹介 <small>任意</small></label>
    <textarea
      id="about"
      rows="2"
      bind:value={wizard.input.about}
      oninput={(event) => input(event, "about")}
      onblur={() => blur("about")}
      aria-invalid={!!wizard.errors.about}
      aria-describedby="about-error"
    ></textarea>
    {@render error("about")}
  </div>
  <div class="field">
    <label for="website">Web サイト <small>任意</small></label>
    <input
      id="website"
      type="url"
      inputmode="url"
      placeholder="https://"
      bind:value={wizard.input.website}
      oninput={(event) => input(event, "website")}
      onblur={() => blur("website")}
      autocomplete="url"
      autocapitalize="none"
      enterkeyhint="done"
      aria-invalid={!!wizard.errors.website}
      aria-describedby="website-error"
    />
    {@render error("website")}
  </div>
  <div class="actions">
    <!-- 押した瞬間に入力欄のエラーが増えてボタンがずれ、クリックが抜けるのを防ぐ -->
    <button
      class="button primary"
      onmousedown={(event) => event.preventDefault()}
    >
      {wizard.keys ? "秘密鍵の保存へ進む" : "秘密鍵の作成へ進む"}
    </button>
  </div>
</form>
