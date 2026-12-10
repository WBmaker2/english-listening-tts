import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages 저장소 이름에 맞춰 base 경로를 바꾼다.
export default defineConfig({
  plugins: [react()],
  base: process.env.GITHUB_ACTIONS ? '/english-listening-tts/' : '/',
});
