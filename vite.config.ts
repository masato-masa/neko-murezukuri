import { defineConfig } from 'vite';

// GitHub Pages のプロジェクトページは /neko-murezukuri/ 配下。本番ビルドだけベースパスを付ける。
// `vite build --mode app` は iPhone アプリ（Capacitor）用。WebView はファイルとして配信するので
// base を相対にし、出力も別フォルダ（dist-app）にする。Web 版は従来どおり。
export default defineConfig(({ command, mode }) => {
  const app = mode === 'app';
  return {
    base: app ? './' : command === 'build' ? '/neko-murezukuri/' : '/',
    build: { outDir: app ? 'dist-app' : 'dist' },
  };
});
