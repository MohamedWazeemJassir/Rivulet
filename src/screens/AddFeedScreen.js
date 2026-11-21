// Add a feed by website or feed URL, with auto-discovery and a preview before following.
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Icon from '../components/Icon';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../store';
import { useTheme } from '../theme';
import { resolveFeed } from '../lib/rss';
import { timeAgo } from '../lib/time';
import { Button, Chips, IconButton, Notice, PromptModal } from '../components/ui';

export default function AddFeedScreen({ route, navigation }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const folders = useStore((s) => s.folders);
  const addFeed = useStore((s) => s.addFeed);
  const addFolder = useStore((s) => s.addFolder);
  const [input, setInput] = useState((route.params && route.params.url) || '');
  const [loading, setLoading] = useState(false);
  const [following, setFollowing] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [folderId, setFolderId] = useState(null);
  const [newFolder, setNewFolder] = useState(false);

  const find = async (value = input) => {
    if (!value.trim()) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      setResult(await resolveFeed(value));
    } catch (e) {
      setError(e.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (route.params && route.params.url) find(route.params.url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const paste = async () => {
    const t = await Clipboard.getStringAsync();
    if (t) {
      setInput(t.trim());
      find(t.trim());
    }
  };

  const follow = async () => {
    setFollowing(true);
    try {
      await addFeed(null, { resolved: result, folderId });
      navigation.goBack();
    } catch (e) {
      setError(e.message);
    } finally {
      setFollowing(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: insets.top + 10, paddingHorizontal: 12 }}>
        <IconButton name="close" onPress={() => navigation.goBack()} />
        <Text style={{ color: colors.text, fontSize: 26, fontWeight: '700', letterSpacing: -0.6, marginLeft: 4 }}>Add a feed</Text>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 24 }}>
        <Text style={{ color: colors.sub, marginBottom: 10, lineHeight: 20 }}>
          Enter a website, blog, YouTube channel or feed address. We'll find the feed for you.
        </Text>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: colors.chip,
              borderRadius: 999,
              paddingHorizontal: 16,
              height: 50,
            }}
          >
            <Icon name="globe-outline" size={18} color={colors.sub} />
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder="Website or feed address"
              placeholderTextColor={colors.sub}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="go"
              onSubmitEditing={() => find()}
              numberOfLines={1}
              style={{ flex: 1, minWidth: 0, height: '100%', marginLeft: 8, color: colors.text, fontSize: input ? 16 : 15, paddingVertical: 0, textAlignVertical: 'center' }}
            />
          </View>
          <Pressable
            onPress={paste}
            style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="clipboard-outline" size={20} color={colors.text} />
          </Pressable>
        </View>

        <Button label="Find feed" icon="search" loading={loading} disabled={!input.trim()} onPress={() => find()} style={{ marginTop: 12 }} />

        {error ? <Notice message={error} style={{ marginTop: 16 }} /> : null}

        {result ? (
          <View style={{ marginTop: 20, backgroundColor: colors.card, borderRadius: 24, padding: 20 }}>
            <Text style={{ color: colors.text, fontSize: 19, fontWeight: '600', letterSpacing: -0.3 }}>{result.title || result.feedUrl}</Text>
            <Text numberOfLines={1} style={{ color: colors.sub, fontSize: 12, marginTop: 2 }}>
              {result.feedUrl}
            </Text>
            <Text style={{ color: colors.sub, fontSize: 13, marginTop: 10, marginBottom: 4 }}>
              {result.items.length} article{result.items.length === 1 ? '' : 's'} · latest from
              {' ' + (result.items[0] && result.items[0].published ? timeAgo(result.items[0].published) : 'recently')}
            </Text>
            {result.items.slice(0, 3).map((it, i) => (
              <Text key={i} numberOfLines={2} style={{ color: colors.text, fontSize: 14, marginTop: 8 }}>
                • {it.title}
              </Text>
            ))}

            <Text style={{ color: colors.sub, fontSize: 13, fontWeight: '600', marginTop: 20 }}>Folder</Text>
            <Chips
              style={{ paddingHorizontal: 0 }}
              value={folderId}
              onChange={(v) => (v === '__new' ? setNewFolder(true) : setFolderId(v))}
              items={[
                { value: null, label: 'None' },
                ...folders.map((f) => ({ value: f.id, label: f.name })),
                { value: '__new', label: '+ New' },
              ]}
            />
            <Button label="Follow" icon="add" loading={following} onPress={follow} style={{ marginTop: 8 }} />
          </View>
        ) : null}
      </ScrollView>

      <PromptModal
        visible={newFolder}
        title="New folder"
        placeholder="Folder name"
        submitLabel="Create"
        onSubmit={(v) => setFolderId(addFolder(v).id)}
        onClose={() => setNewFolder(false)}
      />
    </KeyboardAvoidingView>
  );
}
