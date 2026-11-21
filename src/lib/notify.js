// New-article alerts. No server is involved: Android wakes the app now and then (WorkManager, via
// expo-background-task), the feeds are refreshed, and a local notification is shown for anything new.
import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import * as BackgroundTask from 'expo-background-task';
import { flushStore, setArrivalListener, useStore } from '../store';
import { createNotifier } from './notifyCore';

export const TASK_NAME = 'rivulet-new-articles';
const CHANNEL_ID = 'new-articles';
const INTERVAL_MIN = 30; // a minimum; Android decides the real timing (battery, network, Doze)
const BUDGET_MS = 4 * 60 * 1000; // stop waiting for slow feeds after this long

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const feedOf = (id) => useStore.getState().feeds.find((f) => f.id === id);

export async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'New articles',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

const notifier = createNotifier({
  isActive: () => AppState.currentState === 'active',
  wants: (feedId) => {
    const s = useStore.getState();
    const f = feedOf(feedId);
    return !!s.settings.notify && !!f && f.notify !== false;
  },
  feedName: (feedId) => (feedOf(feedId) || {}).title || '',
  allowed: async () => (await Notifications.getPermissionsAsync()).granted,
  present: async ({ title, body, data }) => {
    await ensureChannel();
    await Notifications.scheduleNotificationAsync({
      content: { title, body, data },
      trigger: Platform.OS === 'android' ? { channelId: CHANNEL_ID } : null,
    });
  },
});

setArrivalListener((feedId, articles) => notifier.add(feedId, articles));

// What the background task does: refresh every feed, save, then announce what is new.
async function runCheck() {
  const s = useStore.getState();
  if (!s.settings.notify || !s.feeds.length || s.refreshing) return;
  const work = s.refreshMany(s.feeds.map((f) => f.id), { background: true });
  await Promise.race([work, new Promise((r) => setTimeout(r, BUDGET_MS))]);
  await flushStore(); // save first, so a crash can't leave articles that would be announced again
  await notifier.flush();
  await new Promise((r) => setTimeout(r, 400)); // let the last SQLite writes (article text) finish
}

// Must run when the JS bundle loads (index.js imports this file), including when Android starts the app headless.
try {
  TaskManager.defineTask(TASK_NAME, async () => {
    try {
      await runCheck();
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
} catch {
  /* task manager unavailable (e.g. Expo Go on Android): alerts simply stay off */
}

// Register or cancel the periodic check so that it matches the setting.
export async function syncRegistration(wanted) {
  try {
    const registered = await TaskManager.isTaskRegisteredAsync(TASK_NAME);
    if (wanted && !registered) await BackgroundTask.registerTaskAsync(TASK_NAME, { minimumInterval: INTERVAL_MIN });
    else if (!wanted && registered) await BackgroundTask.unregisterTaskAsync(TASK_NAME);
  } catch {
    /* background tasks unavailable here (e.g. Expo Go on some platforms) */
  }
}

// Ask for permission (Android 13+ shows a prompt) and start the periodic check.
export async function enableNotifications() {
  try {
    await ensureChannel(); // Android only shows the prompt once a channel exists
    let p = await Notifications.getPermissionsAsync();
    if (!p.granted) p = await Notifications.requestPermissionsAsync();
    if (!p.granted) return { ok: false, reason: 'denied' };
    await syncRegistration(true);
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: 'error', message: (e && e.message) || '' };
  }
}

export const disableNotifications = () => syncRegistration(false);

export const clearDelivered = () => Notifications.dismissAllNotificationsAsync().catch(() => {});

// Where a tapped notification should lead: { articleId, feedId } (either may be null), or null if it isn't ours.
export function targetFromResponse(response) {
  const content = response && response.notification && response.notification.request && response.notification.request.content;
  const d = content && content.data;
  if (!d || typeof d !== 'object') return null;
  if (response.actionIdentifier && response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return null;
  return {
    articleId: typeof d.articleId === 'string' ? d.articleId : null,
    feedId: typeof d.feedId === 'string' ? d.feedId : null,
  };
}

// Calls onTarget for a tap that launched the app and for every later tap. Returns an unsubscribe function.
export function listenForTaps(onTarget) {
  const handle = (r) => {
    const t = targetFromResponse(r);
    if (t) onTarget(t);
    try {
      Notifications.clearLastNotificationResponse();
    } catch {
      /* not available on this runtime */
    }
  };
  try {
    const last = Notifications.getLastNotificationResponse();
    if (last) handle(last);
  } catch {
    /* not available on this runtime */
  }
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}
