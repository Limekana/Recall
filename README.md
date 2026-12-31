# Recall

Recall is a local-first flashcard study app for Android and the web. It focuses on fast set creation, transparent adaptive learning, scheduled review, tests, and lightweight games. Cross-device sync is optional and uses one personal key.

## What is included

- Create, edit, duplicate, archive, and delete study sets
- Add cards manually or import tab-, comma-, semicolon-, and newline-separated text
- Flashcards with keyboard, touch, reverse-direction, and shuffle controls
- Learn mode in short rounds: a card is recognised first, then has to be recalled before it is done; unfinished sessions resume
- Spell mode and read-aloud buttons that use the device's own voices
- A starred-only option in every study mode
- Per-set study settings: language of each side, one or all of several answers, strict spelling
- Due-card Review mode with explainable intervals
- Configurable tests with multiple choice, written recall, and true/false questions
- Match and Block Blast games with locally stored results
- Local progress and session history using IndexedDB via Dexie
- Optional private-key sync between Android and the web
- Automatic record-level merging when two devices change the same library
- Installable offline PWA and a Capacitor Android project
- Unit tests for scheduling, mastery, due-card selection, importing, and answer comparison

## Run on the web

```bash
npm install
npm run dev
```

Production checks:

```bash
npm run lint
npm run test
npm run build
```

The production web build is written to `dist/`. Local-only mode works on any static host; private sync needs the `api/sync.ts` Vercel Function on `recall.limecore.dev`. Client navigation uses URL hashes, so no rewrite rule is required.

## Optional cross-device sync

Recall remains complete without an account or network connection. To enable sync, connect a **private** Vercel Blob store to the Recall project and set these server-side environment variables in Vercel:

```text
BLOB_READ_WRITE_TOKEN
RECALL_SYNC_KEY_SHA256
```

`RECALL_SYNC_KEY_SHA256` is the lowercase SHA-256 hex digest of a randomly generated, high-entropy personal key. Never use a `VITE_` prefix for it or commit the key. Enter the original key on each device's Sync page. Android calls `https://recall.limecore.dev/api/sync`; the website calls its same-origin endpoint. To test the server locally, run `vercel dev` with development credentials configured.

Sync stores one versioned snapshot in private Blob storage behind a key-protected Vercel Function. Every write carries the last known cloud revision and uses a conditional ETag write. If the cloud and device both changed, Recall merges them record by record: the newest edit of each set and card wins, the most recent study result of each card wins, sessions are combined, and deletions carry over. The prior Supabase migration in `supabase/migrations/` is historical and is not used by the current app; do not remove its old cloud copy until the new sync is verified on both devices.

## Run on Android

Android Studio and a JDK compatible with the installed Android Gradle plugin are required.

```bash
npm run android:sync
npm run android:open
```

In Android Studio, select a connected device or emulator and run the `app` configuration. The Capacitor application ID is `com.limecore.recall`.

## Architecture

The UI, learning engine, and persistence are intentionally separate:

```text
React UI → pure study engine → RecallRepository → Dexie / IndexedDB
                                      ↕ optional snapshot sync
                         Vercel Function + private Blob
```

`src/engine/learningEngine.ts` accepts current card state plus an answer event and returns the next state. Dexie remains the authoritative working copy; the sync layer exports and restores complete versioned snapshots through the repository boundary.

## Learning model

The v1 algorithm is deliberately simple and testable, not presented as scientifically optimal:

- Typed recall adds the most mastery, self-graded recall less, and multiple choice and true/false the least.
- Correct streaks add a small capped bonus.
- Review intervals grow at most 2.5× the time that really passed since the last answer, so cramming a card still brings it back the next day.
- Wrong answers reduce mastery, clear the streak, and schedule a near-term review.
- Learn (`src/engine/learnSession.ts`) asks rounds of 7. A card below 35 mastery starts with multiple choice, and only a typed or self-graded answer finishes it. Missed cards open the next round.
- Review and Block Blast pick the format from mastery: low-mastery cards mostly use multiple choice, high-mastery cards mostly recall. The choice is deterministic for a given card and attempt count. Block Blast asks for the term when the definitions are too long to list as four answers on a phone.
- Answers longer than 60 characters or 8 words are self-graded instead of typed.

The engine can later be replaced with FSRS without changing the UI or storage boundary.

## Privacy and offline behavior

All sets, cards, progress, and session history remain in the browser or app WebView database. Recall has no analytics. Recall itself makes network requests only when a user opts into sync, and disconnecting does not delete local study data. The personal key is saved on each connected device; its hash, not the key, is stored in the server configuration. Vercel hosts the private cloud copy; this is not end-to-end encrypted storage.

Reading aloud uses the browser's or Android's speech engine. Recall prefers voices installed on the device, but if a browser has only online voices, the text goes to that browser's speech service.
