# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **src/app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Class plans

The class planner marks combinations with a `Combo:` prefix so they stand out from drills. Older unmarked combinations are highlighted when they match a saved combination.

Class plans can record a fixed coach fee or an hourly rate calculated from the class start and end times. Set the payment status to Paid when received. Future and same-day unpaid classes are shown as upcoming, while cancelled classes are excluded from outstanding earnings. Class templates retain the pay method and rate, not payment status.

Saved combinations can also be added to a class plan directly from the Combo Builder.

## Combo Builder

The builder has separate **Build** and **Saved** views. Build a sequence by searching techniques or filtering by discipline and technique category. Favourite techniques and recently used techniques appear in Quick Add.

When the AI testing preview is unlocked in Settings, the builder can draft a combination. AI output is restricted to techniques from the active filters and is placed into the editable draft for coach review; the existing local generator remains available.

While building:

- Add or duplicate steps with one tap.
- Move steps with the up/down controls or by dragging them vertically.
- Remove the last step with **Undo**, or remove an individual step.
- Start a random sequence based on the active discipline and category filters.
- Add an optional name, difficulty, notes and combat style before saving.
- See the current sequence beside the technique library so it remains visible while browsing.

Drafts save automatically on the device and are restored when the builder is reopened. Clearing a populated draft requires confirmation. Saved combinations are sorted with favourites first and show their discipline, difficulty, step count, sequence and notes. A saved combination can be reused, favourited, deleted with undo, or added directly to a class.

## PT payments

PT booking rates and payment statuses are included in the earnings report. Older bookings may be missing their rates; add them from the student's PT booking history or the PT booking editor. Sessions without a valid rate appear in the breakdown but are excluded from monetary totals.

## Calendar

Planned PT sessions and classes can be linked to the device's calendar from the Home schedule or the Bookings screen. Combat Coach stores the event ID, updates linked events when session times change, removes them when sessions are cancelled or deleted, and refreshes linked PT times when the device calendar changes. The app requests calendar read/write access only to manage these linked events.

The Bookings screen also retains the option to export all upcoming sessions as an `.ics` file for other calendar services.

## Booking policies and requests

Settings controls minimum booking notice, cancellation notice, late cancellation fees, package-credit restoration, and coach availability. The app enforces those rules for schedule creation and booking requests. A self-booking form can be opened from the schedule or shared as an app link; requests remain pending until accepted or declined by the coach.

The Bookings calendar can store explicit one-day PT availability windows. They appear as green calendar markers and agenda cards, create linked device-calendar events, and override recurring weekly public-booking hours for that date when availability is published.

## Student progress

Student profiles show goals, target dates, milestones, recent progress ratings, trend bars, and recent coach feedback from progress records.

## Cloud sync

Cloud sync is optional and available in rebuilt Android and iOS apps. In Settings, request an email sign-in link on the device, open the link on that same device, then choose **Connect this device**. Use the same email account on each device. Your local records are linked to that account; sign back in to the same account after signing out.

Coaching records, combinations, custom techniques and the combo builder draft sync through Supabase. Photos and videos remain on their original device. Device preferences, app lock, reminders, diagnostics and the active timer are device-specific. Booking and class reminders are recreated on each device.

The app remains usable offline. Sync runs on Home when the app is active and periodically while it remains there; it waits while the round timer is running. You can also use **Sync now** in Settings. Sync briefly blocks interaction while applying changes. Errors and conflicting offline edits are shown in Settings; choose which version to keep for each conflict.

Deleting an individual record syncs that deletion to your other devices. **Delete all data** in Settings disconnects and clears this device only; it does not delete cloud records. Unsynced changes on the device are lost. Sync is not a replacement for keeping separate backups. To switch to a different cloud account, back up any data you need and delete this device's data first. Cloud records are not end-to-end encrypted and are accessible to the project operator.

### Supabase setup

An administrator must complete these steps before connecting real data:

1. In the Supabase SQL editor, run [the cloud sync schema](../backend/cloud-sync.sql) once on the intended project. It enables row-level security and restricts each account to its own records.
2. In **Authentication → URL Configuration**, add `com.srlwatts.mobile://auth/callback` to the redirect URLs. Keep the email magic-link template enabled.
3. Configure encrypted GitHub Actions secrets named `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The build workflows inject them into the app at build time. For local development, use the ignored `.env.local` file described by [the example](./.env.example). Never put the secret/service-role key in the app.
4. Configure custom SMTP before production. Supabase's default email service is restricted to project team addresses and is rate-limited; see [Supabase SMTP documentation](https://supabase.com/docs/guides/auth/auth-smtp).
5. Rebuild the app for Android or iOS. The new native cryptography module and link scheme require a development or production build; Expo Go is not supported.
6. For secure public booking, apply [the public booking schema](../backend/public-booking.sql), run the **Deploy Public Booking Web** workflow, and copy its deployment URL plus `/booking-request` into the encrypted GitHub Actions secret `EXPO_PUBLIC_BOOKING_URL`. Publish availability from the Bookings screen; the app appends the secure coach token automatically. Never expose a Supabase service-role key to the app.
7. For the optional AI testing preview, configure the `SUPABASE_ACCESS_TOKEN` and `OPENAI_API_KEY` GitHub Actions secrets, then run the **Deploy Coach Assistant** workflow. The workflow also accepts `vars.OPENAI_API_KEY` as an override for existing repository setup, but a secret is strongly recommended because variables are not secret. The workflow derives the project reference from an `EXPO_PUBLIC_SUPABASE_URL` Actions variable or secret, so the app and function target the same Supabase project. A manual input, the non-sensitive `SUPABASE_PROJECT_REF` Actions variable, or the legacy secret can override it. `OPENAI_MODEL` is an optional Actions variable. The OpenAI key is deployed as an Edge Function secret and is never included in the mobile app, cloud sync, or backups. Users can unlock the preview for testing in Settings; no payment is taken.

Before using client information, test sign-in, offline edits, conflict resolution, deletion and reinstall on two devices using synthetic records. Use a second account to verify isolation. The schema and app have local automated tests, but live project and native-device verification must be completed for each deployment.

## Round timer

Three quick-start presets provide one-tap access to common timers: **3 × 3**, **5 × 3** and **10 × 2**. Custom rounds, work and rest durations can still be configured, saved, renamed and selected as presets.

The timer continues while navigating within the app. A draggable active-timer overlay appears on the Home screen; tap it to return to the timer, or drag it away from other controls. Pause, resume and reset remain available during the active session.

While the timer is running, the app prevents the phone screen from sleeping even if you navigate to another screen. The screen-sleep lock is released when the timer is paused, completed, or reset. On Android, the native timer also keeps processing while the app is backgrounded; iOS cannot prevent system locking while the app itself is in the background.

An Android home-screen widget shows the active round, status and latest countdown. Tap it to open the timer. It requires a rebuilt Android app. iOS WidgetKit/Live Activity still requires an Apple Widget extension and a separate native EAS build configuration.

Automatic local backups are encrypted with a device-protected key. Shared JSON exports remain portable plaintext by design, so store them only in a trusted location. Diagnostics redact common email, phone and token patterns before storage and sharing.

In landscape, an active timer becomes an edge-to-edge, non-scrolling display. The status bar, app header and navigation are hidden to maximise the clock; use **Back** to leave the immersive view. Rotating the device does not create a second timer.

In Settings, choose and preview separate sounds for round starts, rest starts, the round warning, the rest countdown and session completion. Timer volume is adjustable up to the phone's media-volume setting; save preferences to apply changes.

Completed timers can be saved to session history. On Android, the running timer uses an ongoing lock-screen notification. Allow notifications and enable lock-screen notification visibility in device settings. This feature requires a rebuilt Android development or production app; it is not available in Expo Go. Sound and vibration cues depend on the app's JavaScript running and may not play while the app is backgrounded or the phone is locked. The timer is not restored after the app is force-stopped. Lock-screen display is not currently supported on iOS.

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **example** directory and create a blank **src/app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
