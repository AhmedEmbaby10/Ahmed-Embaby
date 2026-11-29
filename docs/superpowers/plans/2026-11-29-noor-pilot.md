# Noor Pilot (Branch Level, Unit 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An offline Android APK (debug-signed, for a Poco X3) where an 8–10-year-old teaches the robot "Noor" three objects with the camera across lessons 1.1–1.4 of the curriculum, then finishes with a "fix Noor" assessment, in Arabic or English.

**Architecture:** A vanilla TypeScript single-page web app built with Vite and wrapped with Capacitor into an Android APK. A local MobileNetV2 (alpha 0.5) model turns camera frames into 1280-number feature vectors in TensorFlow.js. A hand-written KNN classifier learns from those vectors instantly. Only vectors and progress are persisted, in IndexedDB; images never leave memory. All copy lives in `src/content/{ar,en}.json`.

**Tech Stack:** TypeScript 5, Vite 5, Vitest + fake-indexeddb, Playwright (pre-installed Chromium, fake camera), @tensorflow/tfjs 4.x, idb-keyval, Capacitor 6 (Android), Android SDK 34 + Gradle, JDK 21.

**Spec:** `docs/superpowers/specs/2026-11-29-noor-pilot-design.md`, which relies on `docs/curriculum/2026-11-28-curriculum-draft.md` (sections 3.1–3.3 and Branch Unit 1).

## Global Constraints

- **No network at runtime.** Every asset, including the model, is bundled. No analytics, no CDN, no fonts from the web. (Spec §4, §5)
- **No image or audio leaves the device, and no image is persisted.** Only feature vectors and progress go to IndexedDB. "Start over" deletes all of it. (Spec §5, §7.1)
- **Languages:** Arabic (simplified MSA, `dir="rtl"`) and English (`dir="ltr"`), chosen on the first screen and switchable from settings. Every user-visible string comes from `src/content/{ar,en}.json`. Nothing is hard-coded in TS.
- **Copy rules:** never contradict the curriculum §3.1 misconception table. Noor never scolds, guilts or pressures (§3.2). Branch level adds the English term beside the Arabic term, e.g. "البيانات (Data)".
- **Noor's face is a screen** showing SVG expressions (curriculum §3.2).
- **Capture:** 15 minimum and 30 maximum training images per class, captured while a button is held, one frame every 150 ms.
- **Classes:** exactly 3 in lessons 1.1–1.3. The child names each one (1–20 characters, unique, trimmed). Empty input means the default name from the content file.
- **Target device:** Poco X3, Android Chrome WebView. Portrait layout at 393×873 CSS px. Rear camera by default, with a flip button.
- **Model:** MobileNetV2 alpha 0.5, 224×224 input, `include_top=False`, `pooling='avg'`, giving 1280-dimension embeddings. Converted to a TF.js layers model in `public/models/mobilenet_v2_050/` and committed.
- **Repository is private.** Commit only to branch `claude/sleepy-knuth-equ0hc`.

## Review Focus

1. **Camera permission denied or no camera:** Noor explains kindly, offers "try again", and never shows a blank screen or crashes. (Task 6)
2. **App killed or reopened mid-unit:** the child resumes at the same lesson with their trained Noor intact. (Tasks 5, 8)
3. **A very short press gives fewer than 15 images:** the child cannot continue, and Noor encourages more pictures. (Task 6)
4. **No Arabic text-to-speech voice on the phone:** the "listen" button hides, and the text stays readable. (Task 7)
5. **Language switch mid-unit:** every key exists in both languages and the layout direction flips. (Task 2)

---

### Task 1: Project scaffold

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `index.html`, `src/main.ts`, `src/styles.css`, `.gitignore`, `tests/unit/smoke.test.ts`, `tests/e2e/smoke.spec.ts`

**Interfaces:**
- Produces: npm scripts `dev`, `build` (outputs `dist/`), `test` (vitest run), `e2e` (playwright test --trace off). `index.html` has `<div id="app">`.

- [ ] **Step 1:** Init with exact dependency versions pinned (no `^`): typescript, vite, vitest, fake-indexeddb, @playwright/test matching the pre-installed Playwright (`node -e "console.log(require('playwright/package.json').version)"`), @tensorflow/tfjs, idb-keyval. `.gitignore`: `node_modules`, `dist`, `android/app/build`, `android/.gradle`, `*.apk`, `test-results`.
- [ ] **Step 2:** Write the smoke tests. Unit: `expect(1+1).toBe(2)`. E2E: the page at `/` has `#app`. Playwright `webServer` runs `vite preview` after `vite build`, viewport 393×873, and Chromium args `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`.
- [ ] **Step 3:** Run `npm test && npm run e2e`. Expected: both PASS.
- [ ] **Step 4:** Commit: `chore: scaffold Vite + TS app with unit and e2e tests`.

### Task 2: i18n engine and content files

**Files:**
- Create: `src/i18n.ts`, `src/content/ar.json`, `src/content/en.json`, `tests/unit/i18n.test.ts`

**Interfaces:**
- Produces: `type Lang = 'ar' | 'en'`; `setLang(lang: Lang): void`, which sets `document.documentElement.lang` and `dir`; `getLang(): Lang`; `t(key: string, vars?: Record<string, string | number>): string`, which replaces `{name}` placeholders and throws on a missing key in dev. Content files are flat key → string maps. Later tasks add their keys to **both** files.

- [ ] **Step 1: Failing tests** in `tests/unit/i18n.test.ts`:
  - `keys match in both languages`: the key sets of ar.json and en.json are equal.
  - `no empty strings`: every value is non-empty after trim.
  - `placeholders match`: for each key, the set of `{x}` tokens is equal across languages.
  - `setLang flips dir`: `setLang('ar')` gives `dir === 'rtl'`; `setLang('en')` gives `'ltr'`.
  - `t interpolates`: with key `test.hello` = `"Hi {name}"`, `t('test.hello',{name:'Sara'}) === 'Hi Sara'`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/i18n.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `src/i18n.ts` and seed both JSON files with `app.title` ("نور" / "Noor") and `test.hello`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add bilingual i18n with RTL/LTR switching`.

### Task 3: KNN classifier and evaluation

**Files:**
- Create: `src/ml/knn.ts`, `src/ml/evaluate.ts`, `tests/unit/knn.test.ts`

**Interfaces:**
- Produces:
  - `class KnnClassifier { addExample(label: string, vec: Float32Array): void; count(label: string): number; labels(): string[]; keepOnly(label: string, n: number): void; clear(): void; predict(vec: Float32Array, k?: number): Prediction; toJSON(): SerializedKnn; static fromJSON(s: SerializedKnn): KnnClassifier }`
  - `type Prediction = { label: string; confidences: Record<string, number> }`, where confidences sum to 1 over all known labels.
  - `type SerializedKnn = { examples: Record<string, number[][]> }`
  - `evaluate(clf: KnnClassifier, tests: { label: string; vec: Float32Array }[]): { correct: number; total: number; perLabel: Record<string, { correct: number; total: number }> }`
- Algorithm: cosine similarity (vectors L2-normalised on add and predict); `k = min(10, total examples)`; each of the top-k votes for its label with weight 1. `keepOnly` keeps the **first** n examples of that label.

- [ ] **Step 1: Failing tests**, using synthetic 4-dimension vectors around anchors A=[1,0,0,0], B=[0,1,0,0], C=[0,0,1,0] with small noise:
  - `predicts nearest class`: 15 each of A, B, C; a noisy A predicts `'A'` with confidence > 0.8.
  - `unknown input still gets a confident label`: input [0,0,0,1]+ε returns one of A, B, C, with its confidences still summing to 1. (This is the behaviour lesson 1.3 teaches.)
  - `keepOnly shrinks a class`: after `keepOnly('A',3)`, `count('A') === 3`.
  - `round-trips through JSON`: the predictions are identical after `fromJSON(toJSON())`.
  - `evaluate counts`: 10 test vectors, 7 labelled correctly, gives `{correct:7,total:10}`, with perLabel filled.
  - `predict with no examples throws`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add KNN classifier and evaluation`.

### Task 4: Local MobileNet embedder

**Files:**
- Create: `scripts/convert_model.py`, `public/models/mobilenet_v2_050/` (model.json + shards, committed), `src/ml/embedder.ts`, `tests/e2e/embedder.spec.ts`, `tests/e2e/fixtures/embed.html` (test-only page)

**Interfaces:**
- Produces: `interface Embedder { embed(src: HTMLVideoElement | HTMLCanvasElement): Float32Array /* length 1280 */; }`; `loadEmbedder(): Promise<Embedder>`, which loads `./models/mobilenet_v2_050/model.json` and runs one warm-up inference. The image is centre-cropped to a square, resized to 224, and scaled to [-1, 1]. Use `tf.tidy`.

- [ ] **Step 1:** Write `scripts/convert_model.py`. It builds `tf.keras.applications.MobileNetV2(alpha=0.5, input_shape=(224,224,3), include_top=False, pooling='avg', weights='imagenet')` and saves it with `tensorflowjs.converters.save_keras_model` to `public/models/mobilenet_v2_050`. Run it once in a scratch venv (`pip install tensorflow-cpu tensorflowjs`). The weights come from storage.googleapis.com/tensorflow/keras-applications, which is reachable from this container. Expected: `model.json` plus shards, about 3 MB in total.
- [ ] **Step 2: Failing e2e test** `embedder returns 1280 numbers and makes no outside requests`. The test page draws a red canvas and a blue canvas and embeds both. The test asserts that each length is 1280, that the cosine similarity of red vs red is above 0.99, and that red vs blue is below the red-vs-red value. It records every request with `page.on('request')` and asserts that each URL's origin equals the preview server origin.
- [ ] **Step 3:** Run `npm run e2e -- embedder`. Expected: FAIL.
- [ ] **Step 4:** Implement `src/ml/embedder.ts`. Use the WebGL backend, with a fallback to CPU if WebGL is unavailable.
- [ ] **Step 5:** Run the test. Expected: PASS.
- [ ] **Step 6:** Commit: `feat: bundle local MobileNetV2 embedder`.

### Task 5: Persistence of progress and Noor's memory

**Files:**
- Create: `src/storage.ts`, `tests/unit/storage.test.ts`

**Interfaces:**
- Consumes: `SerializedKnn` (Task 3), `Lang` (Task 2).
- Produces:
  - `type Progress = { lang: Lang; childName?: string; classNames: string[]; lessonDone: Record<'1.1'|'1.2'|'1.3'|'1.4'|'end', boolean>; current: ScreenId; log: LogEntry[] }`
  - `type LogEntry = { at: number; event: string; detail?: string }`
  - `type ScreenId = 'lang' | 'intro' | '1.1' | '1.2' | '1.3' | '1.4' | 'end' | 'observer'`
  - `saveProgress(p: Progress): Promise<void>`, `loadProgress(): Promise<Progress | null>`, `saveModel(s: SerializedKnn): Promise<void>`, `loadModel(): Promise<SerializedKnn | null>`, `logEvent(event: string, detail?: string): Promise<void>`, `resetAll(): Promise<void>`. These use idb-keyval keys `progress` and `model`.

- [ ] **Step 1: Failing tests** (fake-indexeddb):
  - `round-trips progress`.
  - `round-trips model`.
  - `resetAll wipes everything`: both loads return null.
  - `logEvent appends with timestamp`.
  - `stored data has no image data`: after saving a model and progress, no stored value's JSON contains `data:image` or a `Blob`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: persist progress and Noor's memory locally`.

### Task 6: Camera and hold-to-capture

**Files:**
- Create: `src/camera.ts`, `src/ui/capture.ts`, `tests/unit/capture.test.ts`, `tests/e2e/camera.spec.ts`

**Interfaces:**
- Consumes: `Embedder` (Task 4), `t` (Task 2).
- Produces:
  - `startCamera(video: HTMLVideoElement, facing: 'environment' | 'user'): Promise<CameraResult>`, where `type CameraResult = { ok: true; stop(): void } | { ok: false; reason: 'denied' | 'unavailable' }`.
  - `renderCameraError(root: HTMLElement, reason, onRetry: () => void)`: Noor plus the text `camera.denied` or `camera.unavailable`, and a retry button.
  - `createCaptureButton(opts: { video: HTMLVideoElement; embedder: Embedder; min: 15; max: 30; intervalMs: 150; onFrame(vec: Float32Array, thumb: string): void; onCount(n: number): void }): HTMLButtonElement`. It captures while pointer-down and stops at max. The thumbnail is a small in-memory data URL used only for on-screen display.
  - `canContinue(count: number, min = 15): boolean`.
  - Content keys: `camera.denied`, `camera.unavailable`, `camera.retry`, `camera.flip`, `capture.hold`, `capture.count`, `capture.needMore`.

- [ ] **Step 1: Failing unit tests:** `canContinue(14)` is false and `canContinue(15)` is true; a capture loop driven by fake timers stops at 30 frames even if held longer.
- [ ] **Step 2: Failing e2e tests:**
  - `camera denied shows Noor's message and retry`: override `navigator.mediaDevices.getUserMedia` to reject with `NotAllowedError`; expect the text of `camera.denied` and a retry button.
  - `holding capture with fake camera counts up to 30`.
- [ ] **Step 3:** Run the tests. Expected: FAIL.
- [ ] **Step 4:** Implement.
- [ ] **Step 5:** Run the tests. Expected: PASS.
- [ ] **Step 6:** Commit: `feat: camera access, errors and hold-to-capture`.

### Task 7: Noor character and speech

**Files:**
- Create: `src/noor/noor.ts`, `src/noor/faces.ts`, `src/speech.ts`, `tests/unit/speech.test.ts`

**Interfaces:**
- Produces:
  - `type Expression = 'happy' | 'curious' | 'thinking' | 'surprised' | 'proud' | 'confused'`
  - `renderNoor(root: HTMLElement, expr: Expression, line?: string): void`. Noor is a small robot whose face is a screen. Each expression is an SVG drawn on that screen. Next to Noor is a speech bubble with an optional "listen" button.
  - `canSpeak(lang: Lang): boolean`, true only if `speechSynthesis.getVoices()` has a voice whose `lang` starts with `ar` or `en` respectively.
  - `speak(text: string, lang: Lang): void`.
  - There is no "sad" or "disappointed" expression, by design (no guilt).

- [ ] **Step 1: Failing tests:** with mocked voices `[{lang:'en-US'}]`, `canSpeak('ar')` is false and `canSpeak('en')` is true; with no `speechSynthesis`, `canSpeak` is false. `renderNoor` with `canSpeak` false renders no listen button.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement the SVGs and speech, re-checking voices on the `voiceschanged` event.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add Noor character and optional speech`.

### Task 8: App shell — language, intro, resume, settings, start over

**Files:**
- Create: `src/app.ts`, `src/screens/lang.ts`, `src/screens/intro.ts`, `src/screens/settings.ts`, `src/screens/observer.ts`, `src/state.ts`, `tests/e2e/shell.spec.ts`
- Modify: `src/main.ts`

**Interfaces:**
- Consumes: Tasks 2, 3, 5 and 7.
- Produces:
  - `type Screen = (root: HTMLElement, ctx: AppCtx) => void | (() => void)`, where the returned function is cleanup.
  - `type AppCtx = { progress: Progress; clf: KnnClassifier; embedder(): Promise<Embedder>; go(id: ScreenId): void; save(): Promise<void>; log(e: string, d?: string): void }`
  - `registerScreen(id: ScreenId, s: Screen)`.
- Behaviour:
  - **First run** goes to `lang`, then `intro` ("I'm Noor, I don't know anything yet — will you teach me?"), then `1.1`.
  - **Later runs** go to `progress.current`.
  - **A header** has a back arrow (to the previous finished lesson only) and a settings gear.
  - **Settings** offers a language switch, "start over" (with a confirmation that names the deletion of everything, then `resetAll()` and back to `lang`), and "observer summary".
  - **The observer summary** lists `progress.log` with minutes spent per lesson, the assessment answer and the emoji feedback. It is local only and has no export.
  - **The embedder loads lazily** behind a "Noor is waking up…" screen.

- [ ] **Step 1: Failing e2e tests:**
  - `first run asks language then shows intro in Arabic RTL`.
  - `reload resumes at saved screen`: set progress to `1.2` with a saved model, reload, and land on 1.2.
  - `start over wipes data`: after confirming, IndexedDB has no `progress` or `model` and the language screen shows.
  - `switching language mid-unit flips dir and text`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement, adding all new content keys to both JSON files.
- [ ] **Step 4:** Run `npm test && npm run e2e`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: app shell with language, resume, settings and start over`.

### Task 9: Lesson 1.1 — Data is Noor's food

**Files:**
- Create: `src/lessons/l1_1.ts`, `tests/e2e/l1_1.spec.ts`

**Interfaces:**
- Consumes: `createCaptureButton`, `canContinue`, `KnnClassifier`, `renderNoor` and `AppCtx`.
- Flow (spec §7.2):
  1. **Name the three things:** suggestions pen, cup and book come from content; the naming rules are in Global Constraints.
  2. **For each class:** hold to capture; the "next" button is enabled only when `canContinue`.
  3. **Training animation:** "Noor eats the data" (vectors are already added, so this takes about 1 s).
  4. **Live recognition:** Noor says the top label by text and, if possible, speech.
  5. **Discovery line:** `l11.discover`.
  6. **Mark done:** set `lessonDone['1.1']`, call `save()`, then go to `1.2`.

- [ ] **Step 1: Failing e2e tests:**
  - `cannot continue with fewer than 15 images`.
  - `duplicate or empty class names are handled`: a duplicate is rejected with message `l11.nameTaken`, and an empty name uses the default.
  - `full lesson with fake camera reaches live recognition and saves model`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement, with copy in both languages following the copy rules.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: lesson 1.1 train Noor on three things`.

### Task 10: Lesson 1.2 — Test Noor with new things

**Files:**
- Create: `src/lessons/l1_2.ts`, `tests/e2e/l1_2.spec.ts`

**Interfaces:**
- Consumes: Task 3 `evaluate`, Task 6 and `AppCtx`.
- Flow:
  1. For each class, the child shows a *different* example or angle and captures **5 test frames** labelled with that class. Test frames are **never** added to the classifier.
  2. The result screen reads "Noor got {correct} of {total}", with a per-class breakdown.
  3. Discovery line `l12.discover`, then go to `1.3`.

- [ ] **Step 1: Failing e2e tests:**
  - `test frames do not change the model`: the per-class `count` is unchanged after the lesson.
  - `result shows correct of total 15`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: lesson 1.2 test Noor on unseen examples`.

### Task 11: Lesson 1.3 — Confidence

**Files:**
- Create: `src/lessons/l1_3.ts`, `src/ui/confidenceBars.ts`, `tests/unit/confidenceBars.test.ts`, `tests/e2e/l1_3.spec.ts`

**Interfaces:**
- Produces: `renderConfidenceBars(root: HTMLElement, p: Prediction, names: string[]): void`. It shows one labelled bar per class with a % value, rounded, totalling 100 ±1, and redraws at most every 200 ms from live prediction.
- Flow:
  1. **Live bars.** Challenge `l13.makeItDrop`: the child taps "done" when the top confidence falls below 60%, and the app logs the drop.
  2. **Unknown object.** Challenge `l13.unknown`: "show Noor something you never taught it". The child taps "Noor said ___". Noor then explains, with the `surprised` expression, that it only knows the three things it was taught.
  3. **Discovery line** `l13.discover`: "confidence is not correctness".

- [ ] **Step 1: Failing tests:**
  - Unit: the bars total 100 ±1 for confidences {A:.333,B:.333,C:.334}.
  - E2E: the lesson finishes and saves.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: lesson 1.3 confidence is not correctness`.

### Task 12: Lesson 1.4 — The detective

**Files:**
- Create: `src/lessons/detective.ts` (pure logic), `src/lessons/l1_4.ts`, `tests/unit/detective.test.ts`, `tests/e2e/l1_4.spec.ts`

**Interfaces:**
- Consumes: `KnnClassifier`, `evaluate`, Task 6 and `AppCtx`.
- Produces (pure):
  - `pickWeakClass(names: string[]): string`, which returns the class with the most examples (ties go to the first).
  - `sabotage(clf: KnnClassifier, label: string): number[][]`, which calls `keepOnly(label, 3)` and returns the removed vectors so the UI can say how many Noor "forgot".
  - `needsFallback(weakResult: { correct: number; total: number }): boolean`, true when `correct / total >= 0.8`, i.e. Noor did not make enough mistakes.
  - `type Cause = 'few' | 'background' | 'light' | 'angle'`; `CORRECT_CAUSE: Cause = 'few'`.
- Flow (spec §7.2):
  1. **Snapshot and sabotage.** Snapshot the classifier, then sabotage the weak class. Noor says it "forgot" most pictures of {name}.
  2. **Live test.** The child tests the weak class live with 10 frames.
  3. **Fallback if needed.** If `needsFallback`, the child adds a 4th class that looks like the weak one, with exactly 3 images, then retests 10 frames of the weak class.
  4. **Cause cards.** A wrong card gets the kind reply `l14.notQuite` ("good idea, that happens sometimes… look how many pictures I have of this one") and the child tries again. The right card gets praise.
  5. **Fix.** The child adds varied images (capture up to 30) and retests 10 frames, then sees before vs after as "x/10 → y/10".
  6. **Clean up.** If the fallback class was added, it is removed after the lesson, so the classifier ends with the 3 original classes, the weak class now with its new images.

- [ ] **Step 1: Failing unit tests:**
  - `sabotage leaves 3 and returns the removed`.
  - `needsFallback(8/10)` is true and `needsFallback(7/10)` is false.
  - `pickWeakClass chooses largest`.
- [ ] **Step 2: Failing e2e test:** `lesson completes with fallback path`. With a fake camera every frame is the same, so the weak class stays correct and the fallback path triggers. The test asserts the classifier has exactly 3 labels at the end.
- [ ] **Step 3:** Run the tests. Expected: FAIL.
- [ ] **Step 4:** Implement.
- [ ] **Step 5:** Run the tests. Expected: PASS.
- [ ] **Step 6:** Commit: `feat: lesson 1.4 detective finds and fixes Noor's mistake`.

### Task 13: End screen — certificate, "fix Noor", feedback, parent card

**Files:**
- Create: `src/screens/end.ts`, `src/screens/fixNoor.ts`, `tests/e2e/end.spec.ts`

**Interfaces:**
- Consumes: `AppCtx` and `logEvent`.
- Flow:
  1. **Certificate.** An optional name field shows the name on the certificate; it is stored only in `progress.childName`.
  2. **"Fix Noor".** An SVG illustration shows Noor trained only on orange cats, now failing on a black cat. The child picks the cause from three choices (correct: "it only saw one colour of cat") and the fix from three choices (correct: "show it cats of many colours"). Log `assessment` with the detail `cause=<id>;fix=<id>`. A wrong answer gets a gentle explanation, never a "wrong!" buzzer.
  3. **Emoji question** `end.wantMore` 😀 😐 🙁: log `feedback`.
  4. **Parent card:** text only, with the dinner question and the at-home suggestion from the spec.
  5. Mark `lessonDone.end`.

- [ ] **Step 1: Failing e2e tests:**
  - `assessment answer is logged and visible in observer summary`.
  - `feedback emoji logged`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: end screen with assessment, feedback and parent card`.

### Task 14: Android APK via Capacitor

**Files:**
- Create: `capacitor.config.ts` (appId `com.noor.pilot`, appName "نور", webDir `dist`), `android/` (generated), `scripts/build-apk.sh`
- Modify: `android/app/src/main/AndroidManifest.xml` (add `android.permission.CAMERA` and `uses-feature android.hardware.camera required=false`). Do **not** add the INTERNET permission beyond what Capacitor needs to serve local files.

**Interfaces:**
- Produces: `scripts/build-apk.sh`, which runs `npm run build`, `npx cap sync android`, then `./gradlew assembleDebug`, and copies the result to `out/noor-pilot-debug.apk` (gitignored).

- [ ] **Step 1:** Install Android cmdline-tools in the scratchpad (dl.google.com is reachable), then `sdkmanager "platforms;android-34" "build-tools;34.0.0" "platform-tools"`, and set `ANDROID_HOME`.
- [ ] **Step 2:** Add @capacitor/core, @capacitor/cli and @capacitor/android at exact 6.x versions; run `npx cap add android`; apply the manifest changes.
- [ ] **Step 3:** Make sure Capacitor's WebChromeClient grants the WebView camera request after the Android runtime permission. If getUserMedia does not trigger the runtime prompt, request `CAMERA` in `MainActivity.onCreate`.
- [ ] **Step 4:** Run `bash scripts/build-apk.sh`. Expected: `out/noor-pilot-debug.apk` exists. `aapt dump permissions` lists CAMERA. `aapt dump badging` shows minSdk ≤ 30 (the Poco X3 ships Android 10 and is upgradeable to 12).
- [ ] **Step 5:** Check the APK contents: `unzip -l` includes `assets/public/models/mobilenet_v2_050/model.json`, and the dist JS contains no `http` URL to a third-party origin (`grep -E "https?://" dist/assets/*.js` shows only known-harmless namespace strings, each reviewed).
- [ ] **Step 6:** Commit: `build: package the app as an offline Android APK`.

### Task 15: Owner guides (Egyptian Arabic)

**Files:**
- Create: `docs/pilot/install-apk.md`, `docs/pilot/testing-guide.md`

- [ ] **Step 1:** Write `install-apk.md`: receive the APK, enable "install unknown apps" on the Poco X3 (MIUI path, step by step), install, and allow the camera. It also covers what to do if Play Protect warns (it is a test app the owner built), and how to update by installing a new APK over the old one.
- [ ] **Step 2:** Write `testing-guide.md`:
  - **Preparation:** a good-light room, 3 objects, a charged phone, and the parent's consent.
  - **What to say and not say:** don't explain; ask "what do you think happened?".
  - **A per-child observation sheet:** age, minutes per lesson, where they got stuck, quotes, the "fix Noor" answer (or read it from the observer summary), and the emoji.
  - **The four pilot questions** from the spec, plus showing it to 1–2 children aged 11–14 to see whether they find Noor "childish".
  - **How to use "start over"** between children.
- [ ] **Step 3:** Commit: `docs: owner install and testing guides`.

---

## Self-review notes

- **Spec coverage:**
  - §7.1 flow and resume: Tasks 8 and 5.
  - §7.2 lessons: Tasks 9–13.
  - §7.3 Noor: Task 7.
  - §7.4 voice: Task 7.
  - §7.5 tech and APK: Tasks 4 and 14.
  - §9 guides: Task 15.
  - §4 anti-goals:
    - no image leaves the device: Tasks 4, 5 and 14;
    - no scolding: Task 7 and the copy rules;
    - the child must understand, not just enjoy: Tasks 12 and 13.
- **Real-device check is outside this plan:** only the owner can confirm camera behaviour on the Poco X3. The first APK goes to the owner with Task 15's guide.
