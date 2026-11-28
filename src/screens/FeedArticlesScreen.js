// Articles for one feed or one folder.
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useStore } from '../store';
import { showAlert } from '../lib/dialog';
import { useTheme } from '../theme';
import { useArticleList, useUnreadCounts } from '../hooks';
import ArticleList from '../components/ArticleList';
import { Chips, EmptyState, Header, IconButton, Notice } from '../components/ui';

export default function FeedArticlesScreen({ route, navigation }) {
  const { feedId, folderId } = route.params;
  const { colors } = useTheme();
  const feed = useStore((s) => s.feeds.find((f) => f.id === feedId));
  const folder = useStore((s) => s.folders.find((f) => f.id === folderId));
  const refreshFeed = useStore((s) => s.refreshFeed);
  const refreshMany = useStore((s) => s.refreshMany);
  const loadOlder = useStore((s) => s.loadOlder);
  const feeds = useStore((s) => s.feeds);
  const markFeedRead = useStore((s) => s.markFeedRead);
  const markFolderRead = useStore((s) => s.markFolderRead);
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderNote, setOlderNote] = useState('');
  const { byFeed, byFolder } = useUnreadCounts();
  const data = useArticleList({ feedId, folderId, unreadOnly: filter === 'unread' });

  const targets = feedId ? feeds.filter((x) => x.id === feedId) : feeds.filter((x) => x.folderId === folderId);
  const exhausted = targets.length > 0 && targets.every((x) => x.noMore);

  const onLoadOlder = async () => {
    setLoadingOlder(true);
    setOlderNote('');
    try {
      const results = await Promise.all(targets.filter((x) => !x.noMore).map((x) => loadOlder(x.id)));
      const added = results.reduce((n, r) => n + r.added, 0);
      const failed = results.find((r) => r.error);
      setOlderNote(
        added
          ? `Added ${added} older article${added === 1 ? '' : 's'}.${failed ? ' Some sources could not be reached; try again.' : ''}`
          : failed
            ? `Couldn’t load older articles (${failed.error}). Check your connection and try again.`
            : 'No older articles available. This source only publishes its latest posts.'
      );
    } finally {
      setLoadingOlder(false);
    }
  };

  const unread = feedId ? byFeed[feedId] || 0 : byFolder[folderId] || 0;
  const title = feed ? feed.title : folder ? folder.name : 'Feed';

  const onRefresh = async () => {
    setBusy(true);
    try {
      if (feedId) await refreshFeed(feedId);
      else await refreshMany(feeds.filter((f) => f.folderId === folderId).map((f) => f.id));
    } finally {
      setBusy(false);
    }
  };

  const markAll = () => {
    if (!unread) return;
    showAlert('Mark all as read?', `Mark ${unread} article${unread === 1 ? '' : 's'} in “${title}” as read.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Mark read', onPress: () => (feedId ? markFeedRead(feedId) : markFolderRead(folderId)) },
    ]);
  };

  const banner =
    feed && feed.error ? (
      <Notice title="Couldn’t refresh this feed" message={feed.error} style={{ marginHorizontal: 16, marginVertical: 8 }} />
    ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header
        compact
        title={title}
        subtitle={`${unread} unread`}
        left={<IconButton name="chevron-back" onPress={() => navigation.goBack()} />}
        right={<IconButton name="checkmark-done" onPress={markAll} disabled={!unread} />}
      />
      <Chips
        value={filter}
        onChange={setFilter}
        items={[
          { value: 'all', label: 'All' },
          { value: 'unread', label: 'Unread' },
        ]}
      />
      <ArticleList
        data={data}
        header={banner}
        footer={
          data.length || targets.length ? (
            <View style={{ alignItems: 'center', padding: 16, gap: 8 }}>
              {olderNote ? <Text style={{ color: colors.sub, fontSize: 13, textAlign: 'center' }}>{olderNote}</Text> : null}
              {exhausted ? (
                <Text style={{ color: colors.sub, fontSize: 13 }}>That’s everything this source provides.</Text>
              ) : (
                <Pressable
                  onPress={onLoadOlder}
                  disabled={loadingOlder}
                  style={{ paddingHorizontal: 22, paddingVertical: 12, borderRadius: 999, backgroundColor: colors.card, minWidth: 200, alignItems: 'center' }}
                >
                  {loadingOlder ? (
                    <ActivityIndicator color={colors.accent} />
                  ) : (
                    <Text style={{ color: colors.text, fontWeight: '600' }}>Load older articles</Text>
                  )}
                </Pressable>
              )}
            </View>
          ) : null
        }
        refreshing={busy}
        onRefresh={onRefresh}
        empty={<EmptyState title={filter === 'unread' ? 'Nothing unread' : 'No articles'} text="Pull down to refresh." />}
      />
    </View>
  );
}
