// In-app reader: themed WebView, font size, read-aloud player, full-article mode, save/share, prev/next.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Share, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import * as WebBrowser from 'expo-web-browser';
import * as Haptics from 'expo-haptics';
import Icon from '../components/Icon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../store';
import { showAlert } from '../lib/dialog';
import { useTheme } from '../theme';
import { getContent, getContentSync, saveContent } from '../lib/contentStore';
import { fetchPage } from '../lib/rss';
import { fetchTweetCard, tweetOf } from '../lib/tweet';
import { buildArticleHtml, escapeHtml, extractMainContent, sanitizeHtml, stripHtml } from '../lib/html';
import { longDate } from '../lib/time';
import { IconButton } from '../components/ui';
import { useReadAloud } from '../lib/useReadAloud';
import { nextRate, rateLabel } from '../lib/readAloud';
import { langName } from '../lib/ttsLang';

const FONT_SIZES = [15, 17, 18, 20, 23];

export default function ArticleScreen({ route, navigation }) {
  const { id: initialId, ids = [] } = route.params;
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [currentId, setCurrentId] = useState(initialId);
  const article = useStore((s) => s.articles[currentId]);
  const feed = useStore((s) => (article ? s.feeds.find((f) => f.id === article.feedId) : undefined));
  const fontSize = useStore((s) => s.settings.fontSize);
  const markReadOnOpen = useStore((s) => s.settings.markReadOnOpen);
  const setRead = useStore((s) => s.setRead);
  const toggleSaved = useStore((s) => s.toggleSaved);
  const setSetting = useStore((s) => s.setSetting);

  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [fullMode, setFullMode] = useState(false);
  const idRef = useRef(currentId);
  const webRef = useRef(null);
  const contentRef = useRef('');
  contentRef.current = content;
  const rate = useStore((s) => s.settings.ttsRate) || 1;
  const ttsLang = useStore((s) => s.settings.ttsLang) || 'auto';
  const ttsVoices = useStore((s) => s.settings.ttsVoices);
  // Read aloud: a player (pause/resume, skip, speed) that can also start from a tapped word.
  const ra = useReadAloud({
    title: article ? article.title : '',
    rate,
    ttsLang,
    ttsVoices,
    webRef,
    getFallback: () =>
      stripHtml(contentRef.current)
        .split(/\n+/)
        .map((x) => x.trim())
        .filter(Boolean),
  });

  const loadFull = useCallback(
    async (silent) => {
      const startId = idRef.current;
      const a = useStore.getState().articles[startId];
      if (!a || !a.link) {
        if (!silent) showAlert('No link', 'This article has no web address to load.');
        return;
      }
      setLoading(true);
      try {
        if (tweetOf(a.link)) {
          // A link to a post on X: the page is script-built and needs a sign-in, so ask X's public embed address instead.
          const card = await fetchTweetCard(a.link);
          if (idRef.current !== startId) return;
          setContent(card);
          setFullMode(true);
          if (useStore.getState().articles[startId]?.saved) saveContent(startId, card);
          return;
        }
        // Each page is checked for readable article text; if the first way of asking gives a page we can't use,
        // fetchPage tries the next one.
        const usable = (r) => {
          const m = extractMainContent(r.text, r.url);
          return !!m && stripHtml(m).length >= 200;
        };
        let lastText = '';
        let res;
        try {
          res = await fetchPage(a.link, (r) => {
            lastText = r.text;
            return usable(r);
          });
        } catch (err) {
          if (/^Could not find the article text/.test(err.message) && /id=["']?(root|__next|app)["' >]|__NEXT_DATA__|ng-version/i.test(lastText)) {
            throw new Error('This page builds its text with scripts, so Rivulet cannot read it here');
          }
          throw err;
        }
        const main = extractMainContent(res.text, res.url);
        if (idRef.current !== startId) return;
        setContent(main);
        setFullMode(true);
        if (useStore.getState().articles[startId]?.saved) saveContent(startId, main);
      } catch (e) {
        if (!silent && idRef.current === startId) {
          showAlert('Full article unavailable', `${e.message}. You can open it in the browser instead.`, [
            { text: 'Close', style: 'cancel' },
            { text: 'Open in browser', onPress: () => Linking.openURL(a.link).catch(() => {}) },
          ]);
        }
      } finally {
        if (idRef.current === startId) setLoading(false);
      }
    },
    []
  );

  // Load the stored body whenever the article changes.
  useEffect(() => {
    idRef.current = currentId;
    ra.ctl.reset();
    setFullMode(false);
    const a = useStore.getState().articles[currentId];
    if (a && markReadOnOpen) setRead([currentId], true);
    // Bodies are single-row SQLite reads, so read synchronously: the reader paints without a spinner flash.
    const stored = getContentSync(currentId);
    const body = stored || (a && a.summary ? `<p>${escapeHtml(a.summary)}</p>` : '');
    setContent(body);
    setLoading(false);
    // Feeds that only ship a teaser: pull the full text automatically.
    if (a && a.link && stripHtml(body).length < 500) loadFull(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId]);

  useEffect(() => {
    if (!article) navigation.goBack();
  }, [article, navigation]);

  const html = useMemo(() => {
    if (!article) return '';
    return buildArticleHtml({
      title: article.title,
      author: article.author,
      source: (feed && feed.title) || article.source,
      date: longDate(article.published),
      image: article.image,
      content: sanitizeHtml(content, article.link),
      link: article.link,
      colors,
      fontSize,
      isDark,
    });
  }, [article, feed, content, colors, fontSize, isDark]);

  if (!article) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;

  const idx = ids.indexOf(currentId);
  const prevId = idx > 0 ? ids[idx - 1] : null;
  const nextId = idx >= 0 && idx < ids.length - 1 ? ids[idx + 1] : null;

  const cycleFont = () => {
    const i = FONT_SIZES.indexOf(fontSize);
    setSetting('fontSize', FONT_SIZES[(i + 1) % FONT_SIZES.length]);
  };

  const toggleFull = () => {
    if (fullMode) {
      setFullMode(false);
      setLoading(true);
      getContent(currentId).then((c) => {
        setContent(c || (article.summary ? `<p>${escapeHtml(article.summary)}</p>` : ''));
        setLoading(false);
      });
    } else {
      loadFull(false);
    }
  };

  const tap = (fn) => () => {
    Haptics.selectionAsync().catch(() => {});
    fn();
  };

  const bar = [
    { icon: 'text', onPress: cycleFont, label: 'Size' },
    { icon: ra.open ? 'stop-circle' : 'headset-outline', onPress: () => (ra.open ? ra.ctl.close() : ra.ctl.open()), active: ra.open, label: 'Listen' },
    { icon: fullMode ? 'document-text' : 'document-text-outline', onPress: toggleFull, active: fullMode, label: 'Full text' },
    { icon: article.read ? 'mail-unread-outline' : 'mail-open-outline', onPress: tap(() => setRead([currentId], !article.read)), label: article.read ? 'Unread' : 'Read' },
    { icon: article.saved ? 'bookmark' : 'bookmark-outline', onPress: tap(() => toggleSaved(currentId)), active: article.saved, label: 'Save' },
    { icon: 'share-outline', onPress: () => Share.share({ message: `${article.title}\n${article.link}`, url: article.link }), label: 'Share' },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.card }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingTop: insets.top + 6,
          paddingHorizontal: 8,
          paddingBottom: 6,
          backgroundColor: colors.card,
        }}
      >
        <IconButton name="chevron-back" onPress={() => navigation.goBack()} />
        <Text numberOfLines={1} style={{ flex: 1, color: colors.sub, fontSize: 14, fontWeight: '500', marginHorizontal: 6 }}>
          {(feed && feed.title) || article.source}
        </Text>
        <IconButton name="chevron-up" disabled={!prevId} onPress={() => prevId && setCurrentId(prevId)} />
        <IconButton name="chevron-down" disabled={!nextId} onPress={() => nextId && setCurrentId(nextId)} />
        <IconButton
          name="open-outline"
          onPress={() => article.link && WebBrowser.openBrowserAsync(article.link)}
        />
      </View>

      <View style={{ flex: 1 }}>
        <WebView
          ref={webRef}
          key={`${currentId}-${fontSize}-${isDark}-${fullMode}`}
          originWhitelist={['*']}
          source={{ html, baseUrl: article.link || undefined }}
          style={{ flex: 1, backgroundColor: colors.card, opacity: loading ? 0 : 1 }}
          containerStyle={{ backgroundColor: colors.card }}
          androidLayerType="hardware"
          javaScriptEnabled
          onMessage={(e) => ra.ctl.onMessage(e.nativeEvent.data)}
          domStorageEnabled={false}
          setSupportMultipleWindows={false}
          onShouldStartLoadWithRequest={(req) => {
            if (!req.url || req.url === 'about:blank' || req.url === article.link) return true;
            if (/^https?:|^mailto:/i.test(req.url)) WebBrowser.openBrowserAsync(req.url);
            return false;
          }}
        />
        {loading ? (
          <View
            pointerEvents="none"
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card }}
          >
            <ActivityIndicator size="large" color={colors.accent} />
          </View>
        ) : null}
      </View>

      {/* The player and the toolbar float over the bottom of the article: no bar behind them. */}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
      {ra.open ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            marginHorizontal: 12,
            marginBottom: 8,
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: 28,
            backgroundColor: colors.chip,
          }}
        >
          <IconButton
            name={ra.playing ? 'pause-circle' : 'play-circle'}
            size={36}
            color={colors.accent}
            onPress={() => ra.ctl.toggle()}
          />
          <Pressable
            disabled={!ra.langMissing}
            onPress={() => navigation.navigate('Voices')}
            style={{ flex: 1, marginHorizontal: 6 }}
          >
            <Text numberOfLines={1} style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>
              {ra.now || article.title}
            </Text>
            {ra.langMissing ? (
              <Text numberOfLines={1} style={{ color: colors.accent, fontSize: 11, fontWeight: '600', marginTop: 1 }}>
                {`No ${langName(ra.langMissing).english} voice on this phone. Tap to add one`}
              </Text>
            ) : (
              <Text numberOfLines={1} style={{ color: colors.sub, fontSize: 11, marginTop: 1 }}>
                {ra.playing ? 'Reading aloud' : 'Paused'}
                {ra.mapped ? ' · tap a word to start there' : ''}
              </Text>
            )}
          </Pressable>
          <IconButton name="play-skip-back" size={22} onPress={() => ra.ctl.skip(-1)} />
          <IconButton name="play-skip-forward" size={22} onPress={() => ra.ctl.skip(1)} />
          <Pressable
            onPress={() => {
              const r = nextRate(rate);
              setSetting('ttsRate', r);
              ra.ctl.changeRate(r);
            }}
            style={{ minWidth: 46, alignItems: 'center', paddingVertical: 6, marginLeft: 2, borderRadius: 999, backgroundColor: colors.card }}
          >
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>{rateLabel(rate)}</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={{ paddingTop: 4, paddingBottom: Math.max(insets.bottom, 8), paddingHorizontal: 12 }}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-around',
          paddingVertical: 8,
          paddingHorizontal: 6,
          borderRadius: 999,
          backgroundColor: colors.chip,
        }}
      >
        {bar.map((b) => (
          <Pressable key={b.label} onPress={b.onPress} style={{ alignItems: 'center', minWidth: 52, paddingVertical: 2 }}>
            <Icon name={b.icon} size={23} color={b.active ? colors.accent : colors.text} />
            <Text style={{ fontSize: 10, marginTop: 2, color: b.active ? colors.accent : colors.sub }}>{b.label}</Text>
          </Pressable>
        ))}
      </View>
      </View>
      </View>
    </View>
  );
}
