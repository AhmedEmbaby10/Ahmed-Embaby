// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import ar from '../../src/content/ar.json';
import en from '../../src/content/en.json';
import { setLang, getLang, t } from '../../src/i18n';

const arMap = ar as Record<string, string>;
const enMap = en as Record<string, string>;
const tokens = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

describe('content files', () => {
  it('keys match in both languages', () => {
    expect(Object.keys(arMap).sort()).toEqual(Object.keys(enMap).sort());
  });

  it('no empty strings', () => {
    for (const map of [arMap, enMap]) {
      for (const [k, v] of Object.entries(map)) {
        expect(v.trim().length, k).toBeGreaterThan(0);
      }
    }
  });

  it('placeholders match', () => {
    for (const k of Object.keys(enMap)) {
      expect(tokens(arMap[k]), k).toEqual(tokens(enMap[k]));
    }
  });
});

describe('i18n engine', () => {
  it('setLang flips dir', () => {
    setLang('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');
    expect(getLang()).toBe('ar');
    setLang('en');
    expect(document.documentElement.dir).toBe('ltr');
    expect(document.documentElement.lang).toBe('en');
    expect(getLang()).toBe('en');
  });

  it('t interpolates', () => {
    setLang('en');
    expect(t('test.hello', { name: 'Sara' })).toBe('Hi Sara');
    setLang('ar');
    expect(t('test.hello', { name: 'سارة' })).toContain('سارة');
  });

  it('t throws on a missing key', () => {
    expect(() => t('no.such.key')).toThrow();
  });
});
