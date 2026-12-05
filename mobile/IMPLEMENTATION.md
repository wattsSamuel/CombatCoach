# Coach Tracker sprint implementation

This is an offline-first MVP built on the uploaded Expo SDK 58 project. Existing combo/session tables and EAS project identity are preserved. New records use an additive SQLite table; no destructive migrations.

## Run on a device

From this directory: `npm ci`, `npx expo start` (or `npx expo start --tunnel`). For an Android installable build: `npx eas-cli@latest build --platform android --profile preview`. Run `npx tsc --noEmit` and `npm run lint` before building. `npm run test:timer` uses the project's TypeScript 6 compiler.

## Included
- Combo CRUD, favourites and technique selection.
- Round/rest timer with a digital display, saved presets, pause, resume, reset, bell, vibration, keep-awake and manual completed-session save.
- Student, coach, class and journal records with editing, search and confirmed deletion.
- PT session bookings for rostered or new clients, with a monthly calendar and daily agenda.
- Class completion copies the record into history with a stable ID to prevent duplicates.
- Session history and aggregate session count/minutes.
- Saved timer defaults and JSON export via native sharing.

## Verification and limitations
Pure timer tests passed using the available global TypeScript 5.8 compiler. Full dependency install, Expo lint and full typecheck could not complete in this environment (packages unavailable). No native device or EAS build was run. The Expo SDK documentation was checked for SQLite, audio and keep-awake. The original sprint brief was not supplied; this follows the agreed proposed roadmap.

Attendance, coach assignments and progress are free-text records rather than relational attendance tracking. The class completion operation is two idempotent writes, not an atomic transaction. Timer is designed for foreground use, not guaranteed background alerts; session state is not recovered after process termination. JSON export is a shareable snapshot of the new records and combos, not a full database backup or restore feature; the legacy sessions table is retained but not exposed. No authentication or encryption beyond device storage. Existing branding assets remain unchanged. Native alert, storage and sharing behaviours need device verification.

## Manual acceptance checks
1. Create a combo, restart app, edit, star and delete it.
2. Set 2 rounds of 3 seconds and 2 seconds rest; verify phase boundaries, pause/resume, audible alert and one completed history save.
3. Create, search, update and delete a student and coach; restart to confirm persistence.
4. Create a class with attendees, complete it and verify one history entry.
5. Book PT sessions for different clients; navigate the calendar, edit and delete bookings, and verify data persists after restart.
6. Create and edit journal notes; check history summary.
7. Save timer defaults, save and select a timer preset, reopen timer and confirm values; share JSON and verify records are present.
8. Confirm behaviour on Android and iOS, including keyboard, back navigation and device volume.
