import adapter from "@sveltejs/adapter-static";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";

/** @type {import('@sveltejs/kit').Config} */
const config = {
  preprocess: vitePreprocess(),
  kit: {
    // 全ページをプリレンダリングし、静的ファイルだけを build/ に出力する
    adapter: adapter(),
  },
};

export default config;
