// Shared article list: layout switching, pull-to-refresh, long-press quick actions.
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, RefreshControl, Share } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import * as WebBrowser from 'expo-web-browser';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useStore } from '../store';
import { useTheme } from '../theme';
import { useFeedsById } from '../hooks';
import ArticleCard from './ArticleCard';
import { useTabBarSpace } from './TabBar';
import { ActionSheet } from './ui';

const keyExtractor = (a) => a.id;

export default function ArticleList({ data, header, footer, empty, refreshing = false, onRefresh }) {
  const tabSpace = useTabBarSpace();
  const nav = useNavigation();
  const { colors } = useTheme();
  const feedsById = useFeedsById();
  const layout = useStore((s) => s.settings.layout);
  const openIn = useStore((s) => s.settings.openIn);
  const setRead = useStore((s) => s.setRead);
  const toggleSaved = useStore((s) => s.toggleSaved);
  const [selected, setSelected] = useState(null);

  const ids = useMemo(() => data.map((a) => a.id), [data]);
  // Read on press only, so `open` (and therefore every card's props) doesn't change whenever the list does.
  const idsRef = useRef(ids);
  idsRef.current = ids;

  const open = useCallback(
    (a) => {
      if (openIn === 'browser' && a.link) {
        setRead([a.id], true);
        WebBrowser.openBrowserAsync(a.link);
      } else {
        nav.navigate('Article', { id: a.id, ids: idsRef.current });
      }
    },
    [openIn, nav, setRead]
  );

  const longPress = useCallback((a) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setSelected(a);
  }, []);

  const renderItem = useCallback(
    ({ item }) => (
      <ArticleCard
        article={item}
        feed={feedsById[item.feedId]}
        layout={layout}
        colors={colors}
        onPress={open}
        onLongPress={longPress}
      />
    ),
    [feedsById, layout, colors, open, longPress]
  );

  const actions = selected
    ? [
        {
          label: selected.read ? 'Mark as unread' : 'Mark as read',
          icon: selected.read ? 'mail-unread-outline' : 'checkmark-done-outline',
          onPress: () => setRead([selected.id], !selected.read),
        },
        {
          label: 'Mark this and above as read',
          icon: 'arrow-up-outline',
          onPress: () => {
            const idx = ids.indexOf(selected.id);
            setRead(ids.slice(0, idx + 1), true);
          },
        },
        {
          label: selected.saved ? 'Remove from Saved' : 'Save for later',
          icon: selected.saved ? 'bookmark' : 'bookmark-outline',
          onPress: () => toggleSaved(selected.id),
        },
        {
          label: 'Share',
          icon: 'share-outline',
          onPress: () => Share.share({ message: `${selected.title}\n${selected.link}`, url: selected.link }),
        },
        {
          label: 'Copy link',
          icon: 'copy-outline',
          onPress: () => Clipboard.setStringAsync(selected.link || ''),
        },
        {
          label: 'Open in browser',
          icon: 'open-outline',
          onPress: () => selected.link && WebBrowser.openBrowserAsync(selected.link),
        },
      ]
    : [];

  return (
    <>
      <FlatList
        data={data}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        initialNumToRender={6}
        windowSize={7}
        maxToRenderPerBatch={6}
        updateCellsBatchingPeriod={50}
        removeClippedSubviews
        contentContainerStyle={{ paddingBottom: 24 + tabSpace }}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.accent}
              colors={[colors.accent]}
              progressBackgroundColor={colors.card}
            />
          ) : undefined
        }
      />
      <ActionSheet
        visible={!!selected}
        title={selected ? selected.title : ''}
        actions={actions}
        onClose={() => setSelected(null)}
      />
    </>
  );
}
