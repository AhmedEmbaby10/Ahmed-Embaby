import type { Embedder } from './ml/embedder';

/** Hooks a Playwright test may set on `window.__noorTest` before the app starts. */
export type NoorTestHooks = {
  /** Used instead of the real model, so lessons run fast and deterministically. */
  embedder?: Embedder;
  /** Makes lesson 1.4 take its look-alike path even when Noor already made mistakes. */
  forceFallback?: boolean;
};

declare global {
  interface ImportMetaEnv {
    /** True only in E2E builds (E2E=1, see vite.config.ts). */
    readonly NOOR_E2E?: boolean;
  }
  interface Window {
    __noorTest?: NoorTestHooks;
  }
}

/** The test hooks in an E2E build; always undefined in the app the child gets. */
export function testHooks(): NoorTestHooks | undefined {
  return import.meta.env.NOOR_E2E ? window.__noorTest : undefined;
}
