import './styles.css';
import { registerScreen, startApp } from './app';
import { LESSONS } from './state';
import { langScreen } from './screens/lang';
import { introScreen } from './screens/intro';
import { observerScreen } from './screens/observer';
import { placeholderScreen } from './screens/placeholder';
import { lesson11 } from './lessons/l1_1';

registerScreen('lang', langScreen);
registerScreen('intro', introScreen);
registerScreen('observer', observerScreen);
// Lessons start as placeholders; each lesson task registers its real screen below these.
for (const id of LESSONS) registerScreen(id, placeholderScreen(id));
registerScreen('1.1', lesson11);

void startApp(document.getElementById('app')!);
