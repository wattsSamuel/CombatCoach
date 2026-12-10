# Coach Tracker sprint implementation

This is an offline-first MVP built on the uploaded Expo SDK 58 project. Existing combo/session tables and EAS project identity are preserved. New records use an additive SQLite table; no destructive migrations.

## Run on a device

From this directory: `npm ci`, `npx expo start` (or `npx expo start --tunnel`). For an Android installable build: `npx eas-cli@latest build --platform android --profile preview`. Run `npx tsc --noEmit` and `npm run lint` before building. `npm run test:timer` uses the project's TypeScript 6 compiler.

## Included
- Combo Builder uses Build and Saved views, discipline/category filters, full-text technique search, compact technique cards, favourite/recent quick add, random sequence generation, step duplication, drag or button reordering and automatic draft restoration. Saved cards support reuse, favourites, deletion undo and direct addition to a class plan.
- Round/rest timer includes one-tap 3×3, 5×3 and 10×2 quick starts, custom duration controls, saved presets, pause, resume, reset and a large digital display. A draggable Home overlay opens the active timer, and active landscape mode is edge-to-edge and non-scrolling with app chrome hidden. Existing audio, vibration and lock-screen support remain active, and completed timers can be saved to history.
- Student, coach, class and journal records with editing, search and confirmed deletion. Class plans can be saved as reusable templates; weekly class series support 2–52 occurrences, student rosters and capacity warnings.
- PT session bookings for rostered or new clients, with a monthly date picker, clock-style start-time picker, current-student selection, weekly repeats, PT/class overlap checks, client history and one-hour local reminders. The home panel shows today's sessions or the next upcoming session when none are scheduled today.
- Class schedules warn about overlaps with other classes and PT bookings, can request local reminders 15 minutes, one hour or one day before, and copy completed classes and roster data into history atomically.
- Session history, total training hours, completed-class count and a seven-day activity trend.
- Saved timer defaults and JSON export/merge restore via native sharing and document picker, with a pre-merge preview of new and updated records.
- Shared accessible controls use larger touch targets, meaningful screen-reader labels, scalable text and theme-aware text contrast.

## Verification and limitations
`npm run lint`, `npx tsc --noEmit`, and the timer, booking-schedule, and backup-parser tests pass. `npx expo export --platform android` successfully bundles the app, but does not validate native notification delivery or document picking. No native device test or EAS build was run.

Class rosters link saved students, while attendance notes, coach assignments and progress remain free-text. Class series occurrences can be edited or deleted individually. Timer is designed for foreground use, not guaranteed background alerts; session state is not recovered after process termination. JSON export is a shareable snapshot of records and combos; restore merges by ID and keeps local records not in the file. The legacy sessions table is retained but not exposed. No authentication or encryption beyond device storage. Existing branding assets remain unchanged. Booking reminders require notification permission and a native build; notification delivery, backup file picking and assistive-technology behavior still need physical-device verification.

## Manual acceptance checks
1. Create a combo, filter techniques by discipline and category, reorder and duplicate steps, generate a random sequence, restart the app to confirm draft restoration, then reuse, add to a class, star, delete and undo deletion.
2. Start each quick timer preset; then set 2 rounds of 15 seconds and 5 seconds rest and verify cues at 10 seconds remaining in each work round, cues at 3/2/1 seconds remaining in each rest phase, phase boundaries, pause/resume, the draggable Home overlay, immersive landscape layout and one completed history save.
3. Create, search, update and delete a student and coach; restart to confirm persistence.
4. Save and reuse a class template; create a weekly series with 2 or more occurrences; test overlapping sessions, capacity warnings, roster selection and each reminder interval. Complete a class and verify its history record and status change together.
5. Book PT sessions for current or new clients; select the date on the calendar and start time from the clock picker; verify PT/class overlaps are blocked, weekly repeats create four occurrences, reminders are scheduled, client profiles show history, and the home panel shows the next upcoming session when none are booked today.
6. Create classes with overlapping and adjacent times to verify conflict warnings; enable reminders and verify edit, delete, completion and backup restore update/cancel them. Check history metrics and the seven-day trend.
7. Create and edit journal notes.
8. Set timer defaults using the minute/second pickers, save/select/rename/delete a timer preset, verify quick-start presets, reopen timer and confirm values; share and restore JSON, review the preview counts, verify matching IDs update, and confirm unrelated local records remain.
9. Test text scaling and TalkBack/VoiceOver navigation, touch targets, contrast and reminder delivery on Android and iOS.
