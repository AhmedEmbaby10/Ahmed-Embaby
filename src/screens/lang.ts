import { setLang, t, type Lang } from '../i18n';
import { renderNoor } from '../noor/noor';
import type { Screen } from '../app';

const LANGS: Lang[] = ['ar', 'en'];

/** First screen: each language button is labelled in its own language. */
export const langScreen: Screen = (root, ctx) => {
  const noor = document.createElement('div');
  noor.className = 'noor-slot';
  renderNoor(noor, 'happy');

  const title = document.createElement('h1');
  title.textContent = t('lang.choose');

  const choices = document.createElement('div');
  choices.className = 'lang-choices';
  for (const lang of LANGS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'primary-button';
    b.lang = lang;
    b.dir = lang === 'ar' ? 'rtl' : 'ltr';
    b.textContent = t(`lang.${lang}`);
    b.addEventListener('click', () => {
      setLang(lang);
      ctx.progress.lang = lang;
      ctx.go('intro');
    });
    choices.append(b);
  }

  root.replaceChildren(noor, title, choices);
};
