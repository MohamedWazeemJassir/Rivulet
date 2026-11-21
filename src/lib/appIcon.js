// Switches the launcher icon to match the accent colour (Android activity aliases / iOS alternate icons).
// The native module is absent in Expo Go, so it is loaded lazily and every call is a safe no-op there.
const NAMES = { green: null, blue: 'IconBlue', purple: 'IconPurple', orange: 'IconOrange', pink: 'IconPink' };

let mod;
function load() {
  if (mod === undefined) {
    mod = null;
    // Only load the library when its native module is really in this build (it is not in Expo Go or older APKs);
    // requiring it otherwise throws "Cannot find native module".
    const native = globalThis.expo && globalThis.expo.modules && globalThis.expo.modules.ExpoAlternateAppIcons;
    if (!native) return mod;
    try {
      mod = require('expo-alternate-app-icons');
    } catch (e) {
      mod = null;
    }
  }
  return mod;
}

export async function syncAppIcon(accent, enabled) {
  const m = load();
  if (!m || !m.supportsAlternateIcons) return;
  try {
    const want = enabled ? (NAMES[accent] ?? null) : null;
    if ((m.getAppIconName() || null) === want) return; // already correct: avoids needless launcher refreshes
    await m.setAlternateAppIcon(want);
  } catch (e) {
    // Icon switching is cosmetic; never let it break the app.
  }
}
