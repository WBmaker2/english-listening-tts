import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages 저장소 이름에 맞춰 base 경로를 바꾼다.
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      includeAssets: ['favicon.svg', 'icon-192.png', 'icon-512.png'],
      manifest: {
        name: '영어 듣기 플레이어',
        short_name: '듣기 플레이어',
        description:
          '영어 문장을 미리 입력해 두고 수업 중 버튼 한 번으로 원어민 발음으로 재생하는 교실용 웹앱',
        lang: 'ko',
        theme_color: '#14213d',
        background_color: '#f7f4ec',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        navigateFallback: 'index.html',
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  base: process.env.GITHUB_ACTIONS ? '/english-listening-tts/' : '/',
});
