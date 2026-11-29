import { t } from '../i18n';
import { renderNoor } from '../noor/noor';
import type { Screen } from '../app';

/** Noor wakes up knowing nothing and asks the child to teach it. */
export const introScreen: Screen = (root, ctx) => {
  const noor = document.createElement('div');
  noor.className = 'noor-slot';
  renderNoor(noor, 'curious', t('intro.line'));

  const start = document.createElement('button');
  start.type = 'button';
  start.className = 'primary-button';
  start.textContent = t('intro.start');
  start.addEventListener('click', () => ctx.go('1.1'));

  root.replaceChildren(noor, start);
};
