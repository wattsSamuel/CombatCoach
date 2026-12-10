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

Class plans can record a fixed coach fee or an hourly rate calculated from the class start and end times. Set the payment status to Paid when received; unpaid scheduled classes are included in outstanding earnings. Class templates retain the pay method and rate, not payment status.

## PT payments

PT booking rates and payment statuses are included in the earnings report. Older bookings may be missing their rates; add them from the student's PT booking history or the PT booking editor. Sessions without a valid rate appear in the breakdown but are excluded from monetary totals.

## Round timer

The timer continues while navigating within the app. Tap the active timer on the home screen to return to it. In landscape, an active timer hides the app navigation; use Back to leave it.

In Settings, choose and preview separate sounds for round starts, rest starts, the round warning, the rest countdown and session completion. Timer volume is adjustable up to the phone's media-volume setting; save preferences to apply changes.

On Android, the running timer uses an ongoing lock-screen notification. Allow notifications and enable lock-screen notification visibility in device settings. This feature requires a rebuilt Android development or production app; it is not available in Expo Go. Sound and vibration cues depend on the app's JavaScript running and may not play while the app is backgrounded or the phone is locked. The timer is not restored after the app is force-stopped. Lock-screen display is not currently supported on iOS.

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
