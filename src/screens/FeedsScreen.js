// Subscriptions: folders, feeds, unread counts and management actions.
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import Icon from '../components/Icon';
import { useNavigation } from '@react-navigation/native';
import { useStore } from '../store';
import { showAlert } from '../lib/dialog';
import { isRedditUrl } from '../lib/rss';
import { useTheme } from '../theme';
import { useUnreadCounts } from '../hooks';
import { useTabBarSpace } from '../components/TabBar';
import { ActionSheet, EmptyState, FeedIcon, Header, IconButton, PromptModal, Sheet } from '../components/ui';

function Row({ icon, title, count, onPress, onLongPress, indent, right, subtitle, danger }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      android_ripple={{ color: colors.chip }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        paddingLeft: 14 + (indent ? 24 : 0),
        paddingRight: 14,
        marginHorizontal: 16,
        marginVertical: 3,
        borderRadius: 18,
        backgroundColor: colors.card,
      }}
    >
      <View style={{ width: 30, alignItems: 'center' }}>{icon}</View>
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text numberOfLines={1} style={{ color: colors.text, fontSize: 16, fontWeight: '500' }}>
          {title}
        </Text>
        {subtitle ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
            {danger ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.danger, marginRight: 6 }} /> : null}
            <Text numberOfLines={1} style={{ flex: 1, color: colors.sub, fontSize: 12 }}>
              {subtitle}
            </Text>
          </View>
        ) : null}
      </View>
      {count > 0 ? (
        <View style={{ minWidth: 28, height: 24, paddingHorizontal: 8, borderRadius: 12, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: colors.sub, fontSize: 12.5, fontWeight: '600' }}>{count}</Text>
        </View>
      ) : null}
      {right}
    </Pressable>
  );
}

export default function FeedsScreen() {
  const nav = useNavigation();
  const tabSpace = useTabBarSpace();
  const { colors } = useTheme();
  const feeds = useStore((s) => s.feeds);
  const folders = useStore((s) => s.folders);
  const savedCount = useStore((s) => Object.values(s.articles).filter((a) => a.saved).length);
  const { total, byFeed, byFolder } = useUnreadCounts();
  const {
    addFolder, renameFolder, removeFolder, renameFeed, moveFeed, removeFeed,
    markFeedRead, markFolderRead, refreshFeed, refreshMany, setFeedNotify,
  } = useStore.getState();
  const notifyOn = useStore((s) => !!s.settings.notify);

  const [collapsed, setCollapsed] = useState({});
  const [feedSheet, setFeedSheet] = useState(null);
  const [folderSheet, setFolderSheet] = useState(null);
  const [moveSheet, setMoveSheet] = useState(null);
  const [prompt, setPrompt] = useState(null); // { title, initial, submitLabel, onSubmit }

  const rows = useMemo(() => {
    const out = [];
    for (const fo of folders) {
      const inside = feeds.filter((f) => f.folderId === fo.id);
      out.push({ type: 'folder', key: 'fo_' + fo.id, folder: fo, size: inside.length });
      if (!collapsed[fo.id]) inside.forEach((f) => out.push({ type: 'feed', key: f.id, feed: f, indent: true }));
    }
    const loose = feeds.filter((f) => !f.folderId || !folders.some((fo) => fo.id === f.folderId));
    if (loose.length && folders.length) out.push({ type: 'label', key: 'lbl', text: 'Uncategorized' });
    loose.forEach((f) => out.push({ type: 'feed', key: f.id, feed: f }));
    return out;
  }, [feeds, folders, collapsed]);

  const confirm = (title, message, label, onOk) =>
    showAlert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: label, style: 'destructive', onPress: onOk },
    ]);

  const renderItem = ({ item }) => {
    if (item.type === 'label') {
      return (
        <Text style={{ color: colors.sub, fontSize: 13, fontWeight: '600', paddingHorizontal: 28, paddingTop: 18, paddingBottom: 8 }}>
          {item.text}
        </Text>
      );
    }
    if (item.type === 'folder') {
      const fo = item.folder;
      const open = !collapsed[fo.id];
      return (
        <Row
          icon={<Icon name={open ? 'folder-open' : 'folder'} size={24} color={colors.accent} />}
          title={fo.name}
          subtitle={`${item.size} feed${item.size === 1 ? '' : 's'}`}
          count={byFolder[fo.id] || 0}
          onPress={() => nav.navigate('FeedArticles', { folderId: fo.id })}
          onLongPress={() => setFolderSheet(fo)}
          right={
            <Pressable hitSlop={10} onPress={() => setCollapsed((c) => ({ ...c, [fo.id]: open }))} style={{ paddingLeft: 12 }}>
              <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.sub} />
            </Pressable>
          }
        />
      );
    }
    const f = item.feed;
    return (
      <Row
        indent={item.indent}
        icon={<FeedIcon feed={f} size={28} />}
        title={f.title}
        subtitle={f.error ? (isRedditUrl(f.url) ? 'Reddit ended feeds · hold to remove' : 'Couldn’t load · hold for options') : undefined}
        danger={!!f.error}
        count={byFeed[f.id] || 0}
        onPress={() => nav.navigate('FeedArticles', { feedId: f.id })}
        onLongPress={() => setFeedSheet(f)}
      />
    );
  };

  const header = (
    <View style={{ marginBottom: 8 }}>
      <Row
        icon={<Icon name="albums" size={24} color={colors.accent} />}
        title="All articles"
        count={total}
        onPress={() => nav.navigate('Home')}
      />
      <Row
        icon={<Icon name="bookmark" size={22} color={colors.accent} />}
        title="Saved"
        count={savedCount}
        onPress={() => nav.navigate('Saved')}
      />
      {feeds.length ? (
        <Text style={{ color: colors.sub, fontSize: 13, fontWeight: '600', paddingHorizontal: 28, paddingTop: 18, paddingBottom: 8 }}>
          Feeds
        </Text>
      ) : null}
    </View>
  );

  const feedActions = feedSheet
    ? [
        { label: 'Refresh', icon: 'refresh', onPress: () => refreshFeed(feedSheet.id) },
        { label: 'Mark all as read', icon: 'checkmark-done', onPress: () => markFeedRead(feedSheet.id) },
        {
          label: 'Rename',
          icon: 'pencil',
          onPress: () =>
            setPrompt({
              title: 'Rename feed',
              initial: feedSheet.title,
              onSubmit: (v) => renameFeed(feedSheet.id, v),
            }),
        },
        { label: 'Move to folder', icon: 'folder-outline', onPress: () => setMoveSheet(feedSheet) },
        ...(notifyOn
          ? [
              feedSheet.notify === false
                ? { label: 'Turn on alerts for this feed', icon: 'notifications-outline', onPress: () => setFeedNotify(feedSheet.id, true) }
                : { label: 'Mute alerts for this feed', icon: 'notifications-off-outline', onPress: () => setFeedNotify(feedSheet.id, false) },
            ]
          : []),
        {
          label: 'Unfollow',
          icon: 'trash-outline',
          destructive: true,
          onPress: () =>
            confirm('Unfollow feed?', `“${feedSheet.title}” and its unsaved articles will be removed.`, 'Unfollow', () =>
              removeFeed(feedSheet.id)
            ),
        },
      ]
    : [];

  const folderActions = folderSheet
    ? [
        {
          label: 'Refresh feeds',
          icon: 'refresh',
          onPress: () => refreshMany(feeds.filter((f) => f.folderId === folderSheet.id).map((f) => f.id)),
        },
        { label: 'Mark all as read', icon: 'checkmark-done', onPress: () => markFolderRead(folderSheet.id) },
        {
          label: 'Rename folder',
          icon: 'pencil',
          onPress: () =>
            setPrompt({
              title: 'Rename folder',
              initial: folderSheet.name,
              onSubmit: (v) => renameFolder(folderSheet.id, v),
            }),
        },
        {
          label: 'Delete folder',
          icon: 'trash-outline',
          destructive: true,
          onPress: () =>
            confirm('Delete folder?', 'Feeds inside will move to Uncategorized.', 'Delete', () => removeFolder(folderSheet.id)),
        },
      ]
    : [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header
        title="Feeds"
        subtitle={`${feeds.length} following`}
        right={
          <>
            <IconButton
              name="folder-add"
              onPress={() => setPrompt({ title: 'New folder', placeholder: 'Folder name', submitLabel: 'Create', onSubmit: addFolder })}
            />
            <IconButton name="add-circle" color={colors.accent} size={30} onPress={() => nav.navigate('AddFeed')} />
          </>
        }
      />
      <FlatList
        data={rows}
        keyExtractor={(r) => r.key}
        renderItem={renderItem}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <EmptyState
            icon="logo-rss"
            title="No feeds yet"
            text="Search for a website, paste a feed address, or import your subscriptions from another reader."
            actions={[
              { label: 'Add a feed', icon: 'add', onPress: () => nav.navigate('AddFeed') },
            ]}
          />
        }
        contentContainerStyle={{ paddingBottom: 32 + tabSpace }}
      />

      <ActionSheet visible={!!feedSheet} title={feedSheet ? feedSheet.title : ''} actions={feedActions} onClose={() => setFeedSheet(null)} />
      <ActionSheet visible={!!folderSheet} title={folderSheet ? folderSheet.name : ''} actions={folderActions} onClose={() => setFolderSheet(null)} />

      <Sheet visible={!!moveSheet} title="Move to folder" onClose={() => setMoveSheet(null)}>
        {[{ id: null, name: 'No folder' }, ...folders].map((fo) => (
          <Pressable
            key={String(fo.id)}
            android_ripple={{ color: colors.chip }}
            onPress={() => {
              moveFeed(moveSheet.id, fo.id);
              setMoveSheet(null);
            }}
            style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14 }}
          >
            <Icon name={fo.id ? 'folder-outline' : 'remove-circle-outline'} size={22} color={colors.text} />
            <Text style={{ marginLeft: 16, fontSize: 16, color: colors.text, flex: 1 }}>{fo.name}</Text>
            {moveSheet && moveSheet.folderId === fo.id ? <Icon name="checkmark" size={20} color={colors.accent} /> : null}
          </Pressable>
        ))}
        <Pressable
          android_ripple={{ color: colors.chip }}
          onPress={() => {
            const feedId = moveSheet.id;
            setMoveSheet(null);
            setTimeout(
              () =>
                setPrompt({
                  title: 'New folder',
                  placeholder: 'Folder name',
                  submitLabel: 'Create',
                  onSubmit: (v) => moveFeed(feedId, addFolder(v).id),
                }),
              80
            );
          }}
          style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14 }}
        >
          <Icon name="folder-add" size={22} color={colors.accent} />
          <Text style={{ marginLeft: 16, fontSize: 16, color: colors.accent }}>New folder…</Text>
        </Pressable>
      </Sheet>

      <PromptModal
        visible={!!prompt}
        title={prompt ? prompt.title : ''}
        initial={prompt ? prompt.initial || '' : ''}
        placeholder={prompt ? prompt.placeholder : undefined}
        submitLabel={prompt ? prompt.submitLabel : 'Save'}
        onSubmit={(v) => prompt && prompt.onSubmit(v)}
        onClose={() => setPrompt(null)}
      />
    </View>
  );
}
