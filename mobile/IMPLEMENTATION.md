# Coach Tracker sprint implementation

This is an offline-first MVP built on the uploaded Expo SDK 58 project. Existing combo/session tables and EAS project identity are preserved. New records use an additive SQLite table; no destructive migrations.

## Run on a device

From this directory: `npm ci`, `npx expo start` (or `npx expo start --tunnel`). For an Android installable build: `npx eas-cli@latest build --platform android --profile preview`. Run `npx tsc --noEmit` and `npm run lint` before building. `npm run test:timer` uses the project's TypeScript 6 compiler.

## Included
- Combo CRUD, favourites and technique selection.
- Round/rest timer with a digital display and minute/second duration pickers shared with timer settings, a 10-second work-round warning and 3-2-1 rest countdown tones, manageable saved presets, pause, resume, reset, bell, vibration, keep-awake and manual completed-session save.
- Student, coach, class and journal records with editing, search and confirmed deletion.
- PT session bookings for rostered or new clients, with a monthly date picker, clock-style start-time picker, current-student selection, weekly repeats, overlap checks, client history and one-hour local reminders. The home panel shows today's sessions or the next upcoming session when none are scheduled today.
- Class completion copies the record into history with a stable ID to prevent duplicates.
- Session history and aggregate session count/minutes.
- Saved timer defaults and JSON export/merge restore via native sharing and document picker.

## Verification and limitations
`npm run lint`, `npx tsc --noEmit`, and the timer, booking-schedule, and backup-parser tests pass. `npx expo export --platform android` successfully bundles the app, but does not validate native notification delivery or document picking. No native device test or EAS build was run.

Attendance, coach assignments and progress are free-text records rather than relational attendance tracking. The class completion operation is two idempotent writes, not an atomic transaction. Timer is designed for foreground use, not guaranteed background alerts; session state is not recovered after process termination. JSON export is a shareable snapshot of the new records and combos; restore merges by ID and keeps local records not in the file. The legacy sessions table is retained but not exposed. No authentication or encryption beyond device storage. Existing branding assets remain unchanged. Booking reminders require notification permission and a native build; notification delivery and backup file picking need device verification.

## Manual acceptance checks
1. Create a combo, restart app, edit, star and delete it.
2. Set 2 rounds of 15 seconds and 5 seconds rest; verify a cue at 10 seconds remaining in each work round, cues at 3/2/1 seconds remaining in each rest phase, phase boundaries, pause/resume, and one completed history save.
3. Create, search, update and delete a student and coach; restart to confirm persistence.
4. Create a class with attendees, complete it and verify one history entry.
5. Book PT sessions for current or new clients; select the date on the calendar and start time from the clock picker; verify overlapping sessions are blocked, weekly repeats create four occurrences, reminders are scheduled, client profiles show history, and the home panel shows the next upcoming session when none are booked today.
6. Create and edit journal notes; check history summary.
7. Set timer defaults using the minute/second pickers, save/select/rename/delete a timer preset, reopen timer and confirm values; share and restore JSON, verifying matching IDs update and unrelated local records remain.
8. Confirm behaviour on Android and iOS, including keyboard, back navigation and device volume.
