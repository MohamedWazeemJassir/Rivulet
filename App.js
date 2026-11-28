import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Appearance, Linking, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { DarkTheme, DefaultTheme, NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStore } from './src/store';
import { compactContent } from './src/lib/contentStore';
import { clearDelivered, enableNotifications, listenForTaps, syncRegistration } from './src/lib/notify';
import { showAlert } from './src/lib/dialog';
import { fetchLatest, isDue } from './src/lib/updateCheck';
import { syncAppIcon } from './src/lib/appIcon';
import { useTheme } from './src/theme';
import { DialogHost } from './src/components/ui';
import TabBar, { TAB_BAR_BASE, TabBarSpaceContext } from './src/components/TabBar';
import LoadingScreen from './src/components/LoadingScreen';
import { useUnreadCounts } from './src/hooks';
import HomeScreen from './src/screens/HomeScreen';
import FeedsScreen from './src/screens/FeedsScreen';
import SavedScreen from './src/screens/SavedScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import ArticleScreen from './src/screens/ArticleScreen';
import FeedArticlesScreen from './src/screens/FeedArticlesScreen';
import AddFeedScreen from './src/screens/AddFeedScreen';
import SearchScreen from './src/screens/SearchScreen';
import AboutScreen from './src/screens/AboutScreen';
import VoicesScreen from './src/screens/VoicesScreen';

const navRef = createNavigationContainerRef();
let pendingTarget = null; // a tapped notification that arrived before navigation was ready

// Open what a tapped notification points at: the article, or its feed, or just the app.
function openTarget(t) {
  if (!t) return;
  if (t.updateUrl) {
    Linking.openURL(t.updateUrl).catch(() => {});
    return;
  }
  if (!navRef.isReady()) {
    pendingTarget = t;
    return;
  }
  const st = useStore.getState();
  if (t.articleId && st.articles[t.articleId]) navRef.navigate('Article', { id: t.articleId, ids: [t.articleId] });
  else if (t.feedId && st.feeds.some((f) => f.id === t.feedId)) navRef.navigate('FeedArticles', { feedId: t.feedId });
}

// Once a day (when the app is open), look for a newer release on GitHub and offer the download.
async function checkForUpdate() {
  const s = useStore.getState();
  if (!s.settings.updateCheck || !isDue(s.settings.lastUpdateCheck)) return;
  try {
    const found = await fetchLatest();
    s.setSetting('lastUpdateCheck', Date.now());
    if (!found || s.settings.skippedVersion === found.version) return;
    showAlert(`Rivulet ${found.version} is available`, 'A new version is out. Download it from GitHub and install it over this one. Your feeds and saved articles are kept.', [
      { text: 'Later', style: 'cancel' },
      { text: 'Skip this version', onPress: () => useStore.getState().setSetting('skippedVersion', found.version) },
      { text: 'Download', onPress: () => Linking.openURL(found.url).catch(() => {}) },
    ]);
  } catch {
    /* offline or rate-limited: try again next time */
  }
}

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function Tabs() {
  const { colors } = useTheme();
  const { total } = useUnreadCounts();
  const insets = useSafeAreaInsets();
  return (
    <TabBarSpaceContext.Provider value={TAB_BAR_BASE + Math.max(insets.bottom, 8)}>
    <Tab.Navigator
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        freezeOnBlur: true, // inactive tabs stop re-rendering (e.g. during a refresh) and catch up when shown again
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          title: 'Today',
          tabBarBadge: total > 0 ? (total > 99 ? '99+' : total) : undefined,
        }}
      />
      <Tab.Screen name="Feeds" component={FeedsScreen} />
      <Tab.Screen name="Saved" component={SavedScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} />
    </Tab.Navigator>
    </TabBarSpaceContext.Provider>
  );
}

const STALE_AFTER_MS = 20 * 60 * 1000;

function Root() {
  const { colors, isDark } = useTheme();
  const [hydrated, setHydrated] = useState(useStore.persist.hasHydrated());
  const [splash, setSplash] = useState(true); // animated launch screen, cold start only
  const endSplash = useCallback(() => setSplash(false), []);

  useEffect(() => {
    if (useStore.persist.hasHydrated()) setHydrated(true);
    return useStore.persist.onFinishHydration(() => setHydrated(true));
  }, []);

  // Keep the launcher icon in step with the accent colour.
  const accentKey = useStore((s) => s.settings.accent);
  const matchIcon = useStore((s) => s.settings.matchIcon);
  useEffect(() => {
    if (hydrated) syncAppIcon(accentKey, matchIcon);
  }, [hydrated, accentKey, matchIcon]);

  // First launch: add the starter engineering blogs (no-op after that).
  // A fresh install (empty library, nothing offered yet) also gets the one-time notification prompt below.
  const freshInstall = useRef(false);
  useEffect(() => {
    if (!hydrated) return;
    const st = useStore.getState();
    freshInstall.current = !st.settings.notifyAsked && st.seeded === 0 && st.feeds.length === 0;
    if (!freshInstall.current && !st.settings.notifyAsked) st.setSetting('notifyAsked', true); // existing users: never ask
    st.seedDefaults();
  }, [hydrated]);

  // Ask once, right after the launch animation, whether to allow new-article alerts.
  useEffect(() => {
    if (!hydrated || splash || !freshInstall.current) return;
    freshInstall.current = false;
    const st = useStore.getState();
    st.setSetting('notifyAsked', true);
    showAlert('Stay up to date?', 'Get a notification when your feeds publish new articles. You can change this anytime in Settings.', [
      { text: 'Not now', style: 'cancel' },
      {
        text: 'Allow',
        onPress: async () => {
          const r = await enableNotifications();
          if (r.ok) useStore.getState().setSetting('notify', true);
        },
      },
    ]);
  }, [hydrated, splash]);

  // Refresh on launch, and when returning to the app after a while.
  useEffect(() => {
    if (!hydrated) return undefined;
    const maybeRefresh = () => {
      const s = useStore.getState();
      if (s.settings.refreshOnLaunch && s.feeds.length && Date.now() - s.lastRefresh > STALE_AFTER_MS) s.refreshAll();
    };
    // Let the first frame (cached articles) paint before any network/parsing work starts.
    // (InteractionManager is deprecated, so wait for the next frame, then yield once more.)
    let timer;
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(maybeRefresh, 0);
    });
    const sub = AppState.addEventListener('change', (state) => state === 'active' && maybeRefresh());
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      sub.remove();
    };
  }, [hydrated]);

  // Daily check for a new release: a few seconds after launch, and when returning to the app.
  useEffect(() => {
    if (!hydrated) return undefined;
    const t = setTimeout(checkForUpdate, 6000);
    const sub = AppState.addEventListener('change', (state) => state === 'active' && checkForUpdate());
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, [hydrated]);

  // Once, in the background, long after launch work has finished: compress older saved article text (lossless)
  // and drop text belonging to articles that no longer exist.
  useEffect(() => {
    if (!hydrated) return undefined;
    const t = setTimeout(() => compactContent((id) => !!useStore.getState().articles[id]), 20000);
    return () => clearTimeout(t);
  }, [hydrated]);

  // New-article alerts: keep the periodic check in line with the setting, open tapped notifications, and clear
  // old ones from the tray once the app is open (the articles are right there).
  useEffect(() => {
    if (!hydrated) return undefined;
    syncRegistration(!!useStore.getState().settings.notify);
    clearDelivered();
    const stopTaps = listenForTaps(openTarget);
    const sub = AppState.addEventListener('change', (state) => state === 'active' && clearDelivered());
    return () => {
      stopTaps();
      sub.remove();
    };
  }, [hydrated]);

  // Make native/system popups (permission prompts, pickers, share sheets) follow the app's theme setting too.
  const themeMode = useStore((s) => s.settings.theme);
  useEffect(() => {
    try {
      Appearance.setColorScheme(themeMode === 'system' ? 'unspecified' : themeMode);
    } catch {
      /* older runtimes */
    }
  }, [themeMode]);

  // Paint the native window in the theme colour so nothing flashes white between screens.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.bg).catch(() => {});
  }, [colors.bg]);

  const base = isDark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: { ...base.colors, background: colors.bg, card: colors.card, text: colors.text, border: colors.border, primary: colors.accent },
  };

  if (!hydrated) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <NavigationContainer
      ref={navRef}
      theme={navTheme}
      onReady={() => {
        if (pendingTarget) {
          const t = pendingTarget;
          pendingTarget = null;
          openTarget(t);
        }
      }}
    >
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          animation: 'ios_from_right', // iOS-style push: new screen slides in while the old one parallax-slides out
          animationDuration: 350,
          gestureEnabled: true,
          fullScreenGestureEnabled: true, // swipe back from anywhere on the screen (iOS)
        }}
      >
        <Stack.Screen name="Tabs" component={Tabs} />
        <Stack.Screen name="FeedArticles" component={FeedArticlesScreen} />
        <Stack.Screen name="Article" component={ArticleScreen} />
        <Stack.Screen name="Search" component={SearchScreen} options={{ animation: 'fade' }} />
        <Stack.Screen name="About" component={AboutScreen} />
        <Stack.Screen name="Voices" component={VoicesScreen} />
        <Stack.Screen name="AddFeed" component={AddFeedScreen} options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      </Stack.Navigator>
      <DialogHost />
    </NavigationContainer>
    {splash && <LoadingScreen onDone={endSplash} />}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Root />
    </SafeAreaProvider>
  );
}
