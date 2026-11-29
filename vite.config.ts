import { defineConfig } from 'vite';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Ruling R1: e2e fixture page is an extra input only when E2E=1,
// so the test harness never ships in the APK build.
const input: Record<string, string> = { main: resolve(__dirname, 'index.html') };
const fixture = resolve(__dirname, 'tests/e2e/fixture.html');
const e2e = process.env.E2E === '1';
if (e2e && existsSync(fixture)) {
  input.fixture = fixture;
}

export default defineConfig({
  base: './',
  // Test-only hooks (src/testHooks.ts) are compiled out unless this is an E2E build.
  define: { 'import.meta.env.NOOR_E2E': JSON.stringify(e2e) },
  build: { outDir: 'dist', rollupOptions: { input } },
  preview: { port: 4173, strictPort: true },
});
