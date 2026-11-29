import './styles.css';
import { registerScreen, startApp } from './app';
import { LESSONS } from './state';
import { langScreen } from './screens/lang';
import { introScreen } from './screens/intro';
import { observerScreen } from './screens/observer';
import { placeholderScreen } from './screens/placeholder';
import { lesson11 } from './lessons/l1_1';
import { lesson12 } from './lessons/l1_2';
import { lesson13 } from './lessons/l1_3';
import { lesson14 } from './lessons/l1_4';
import { endScreen } from './screens/end';

registerScreen('lang', langScreen);
registerScreen('intro', introScreen);
registerScreen('observer', observerScreen);
// Lessons start as placeholders; each lesson task registers its real screen below these.
for (const id of LESSONS) registerScreen(id, placeholderScreen(id));
registerScreen('1.1', lesson11);
registerScreen('1.2', lesson12);
registerScreen('1.3', lesson13);
registerScreen('1.4', lesson14);
registerScreen('end', endScreen);

void startApp(document.getElementById('app')!);
