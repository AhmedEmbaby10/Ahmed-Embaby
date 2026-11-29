import { defineConfig } from 'vite';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Ruling R1: e2e fixture page is an extra input only when E2E=1,
// so the test harness never ships in the APK build.
const input: Record<string, string> = { main: resolve(__dirname, 'index.html') };
const fixture = resolve(__dirname, 'tests/e2e/fixture.html');
if (process.env.E2E === '1' && existsSync(fixture)) {
  input.fixture = fixture;
}

export default defineConfig({
  base: './',
  build: { outDir: 'dist', rollupOptions: { input } },
  preview: { port: 4173, strictPort: true },
});
