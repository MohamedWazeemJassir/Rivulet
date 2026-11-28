// The phone's text-to-speech voices. Voices belong to the phone's speech engine (for example Google Speech Services),
// not to Rivulet, so they add nothing to the app's size. Apps can list and use voices but cannot install or delete them:
// that is done in the engine's own screens, which the helpers below open.
import * as Speech from 'expo-speech';
import { Linking, Platform } from 'react-native';

let cache = null;
let inflight = null;

export const cachedVoices = () => cache || [];

// Read the voice list (cached; pass force = true after the user may have installed or removed one).
export function loadVoices(force = false) {
  if (cache && !force) return Promise.resolve(cache);
  if (inflight) return inflight;
  inflight = Speech.getAvailableVoicesAsync()
    .then((v) => {
      cache = Array.isArray(v) ? v : [];
      return cache;
    })
    .catch(() => {
      cache = cache || [];
      return cache;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

async function tryIntent(action) {
  try {
    await Linking.sendIntent(action);
    return true;
  } catch {
    return false;
  }
}

// Android: the engine's "install voice data" screen. Falls back to the system speech settings.
export async function openVoiceInstaller() {
  if (Platform.OS !== 'android') return openSystemSpeechSettings();
  if (await tryIntent('android.speech.tts.engine.INSTALL_TTS_DATA')) return true;
  return openSystemSpeechSettings();
}

// Android: Settings > text-to-speech output, where voices can be added or deleted. iOS: the app's settings page.
export async function openSystemSpeechSettings() {
  if (Platform.OS === 'android') {
    if (await tryIntent('com.android.settings.TTS_SETTINGS')) return true;
    if (await tryIntent('android.settings.ACCESSIBILITY_SETTINGS')) return true;
  }
  try {
    await Linking.openSettings();
    return true;
  } catch {
    return false;
  }
}
