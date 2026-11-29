import { getLang, t, type Lang } from '../i18n';

export type SettingsActions = {
  onLang(lang: Lang): void;
  onObserver(): void;
  onStartOver(): Promise<void>;
  onClose(): void;
};

const LANGS: Lang[] = ['ar', 'en'];

function button(cls: string, text: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}

/** Settings panel shown over the current screen; it is not a screen of its own. */
export function renderSettings(root: HTMLElement, actions: SettingsActions): void {
  const panel = document.createElement('section');
  panel.className = 'settings';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  root.replaceChildren(panel);

  const main = (): void => {
    const title = document.createElement('h2');
    title.textContent = t('settings.title');

    const langLabel = document.createElement('p');
    langLabel.className = 'settings-label';
    langLabel.textContent = t('settings.language');
    const langs = document.createElement('div');
    langs.className = 'settings-langs';
    for (const lang of LANGS) {
      const b = button('choice-button', t(`lang.${lang}`), () => {
        if (lang === getLang()) return;
        actions.onLang(lang);
        main();
      });
      b.lang = lang;
      b.setAttribute('aria-pressed', String(lang === getLang()));
      langs.append(b);
    }

    panel.replaceChildren(
      title,
      langLabel,
      langs,
      button('secondary-button', t('settings.observer'), actions.onObserver),
      button('secondary-button danger', t('settings.startOver'), showConfirm),
      button('primary-button', t('settings.close'), actions.onClose),
    );
  };

  const showConfirm = (): void => {
    const title = document.createElement('h2');
    title.textContent = t('settings.startOver');
    const text = document.createElement('p');
    text.className = 'settings-confirm';
    text.textContent = t('settings.confirmText');
    panel.replaceChildren(
      title,
      text,
      button('primary-button danger', t('settings.confirmYes'), () => void actions.onStartOver()),
      button('secondary-button', t('settings.confirmNo'), main),
    );
  };

  main();
}
