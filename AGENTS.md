# Notes for AI coding assistants

Rivulet is a plain JavaScript Expo (SDK 57) / React Native app. It does **not** use Expo Router or TypeScript.

- Navigation is React Navigation, set up in `App.js`. Screens live in `src/screens/`.
- State is a zustand store (`src/store.js`) persisted to SQLite.
- Install packages with `npx expo install <package>` so versions match the SDK.
- Import icons from `@expo/vector-icons/Ionicons`, never the package root.
- Check Expo API names against https://docs.expo.dev/versions/v57.0.0/ before using them.
- See the project layout in `README.md`.
- Run locally with `npm install` then `npx expo start`. Features using background tasks or notifications need a development build: `npx expo run:android`.
- Keep changes focused, match the existing plain-JavaScript style, and avoid new dependencies unless necessary.
- Test on Android (and iOS if possible) before finishing.
