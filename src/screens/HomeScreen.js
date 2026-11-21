import React, { useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useStore } from '../store';
import { showAlert } from '../lib/dialog';
import { useTheme } from '../theme';
import { useArticleList, useUnreadCounts } from '../hooks';
import ArticleList from '../components/ArticleList';
import { Chips, EmptyState, Header, IconButton } from '../components/ui';

export default function HomeScreen() {
  const nav = useNavigation();
  const { colors } = useTheme();
  const hideRead = useStore((s) => s.settings.hideRead);
  const feedCount = useStore((s) => s.feeds.length);
  const refreshing = useStore((s) => s.refreshing);
  const refreshAll = useStore((s) => s.refreshAll);
  const addStarterBlogs = useStore((s) => s.addStarterBlogs);
  const markEverythingRead = useStore((s) => s.markEverythingRead);
  const [filter, setFilter] = useState(hideRead ? 'unread' : 'all');
  const { total } = useUnreadCounts();
  const data = useArticleList({ unreadOnly: filter === 'unread' });

  const confirmMarkAll = () => {
    if (!total) return;
    showAlert('Mark everything as read?', `${total} unread article${total === 1 ? '' : 's'} will be marked as read.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Mark all read', onPress: markEverythingRead },
    ]);
  };

  let empty;
  if (!feedCount) {
    empty = (
      <EmptyState
        icon="logo-rss"
        title="Follow your first feed"
        text="Add the blogs, news sites and channels you care about and read them all in one place."
        actions={[
          { label: 'Add starter blogs', icon: 'sparkles', onPress: addStarterBlogs },
          { label: 'Add by website or URL', icon: 'add', secondary: true, onPress: () => nav.navigate('AddFeed') },
        ]}
      />
    );
  } else if (filter === 'unread') {
    empty = (
      <EmptyState
        icon="checkmark-done-circle-outline"
        title="You're all caught up"
        text="No unread articles. Pull down to check for new ones."
        actions={[{ label: 'Show all articles', secondary: true, onPress: () => setFilter('all') }]}
      />
    );
  } else {
    empty = <EmptyState title="No articles yet" text="Pull down to refresh your feeds." />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header
        title="Today"
        subtitle={feedCount ? `${total} unread` : undefined}
        right={
          <>
            <IconButton name="search" onPress={() => nav.navigate('Search')} />
            <IconButton name="checkmark-done" onPress={confirmMarkAll} disabled={!total} />
          </>
        }
      />
      <Chips
        value={filter}
        onChange={setFilter}
        items={[
          { value: 'unread', label: 'Unread' },
          { value: 'all', label: 'All' },
        ]}
      />
      <ArticleList data={data} empty={empty} refreshing={refreshing} onRefresh={feedCount ? refreshAll : undefined} />
    </View>
  );
}
