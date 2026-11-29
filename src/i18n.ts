import ar from './content/ar.json';
import en from './content/en.json';

export type Lang = 'ar' | 'en';

const content: Record<Lang, Record<string, string>> = { ar, en };

let current: Lang = 'ar';

export function setLang(lang: Lang): void {
  current = lang;
  const root = document.documentElement;
  root.lang = lang;
  root.dir = lang === 'ar' ? 'rtl' : 'ltr';
}

export function getLang(): Lang {
  return current;
}

export function t(key: string, vars?: Record<string, string | number>): string {
  let text = content[current][key];
  if (text === undefined) {
    // A missing key must never crash a child's screen; only development fails loudly.
    if (import.meta.env.DEV) throw new Error(`Missing i18n key "${key}" for language "${current}"`);
    text = content.en[key] ?? key;
  }
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}
