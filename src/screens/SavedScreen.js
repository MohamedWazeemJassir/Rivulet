import React from 'react';
import { View } from 'react-native';
import { useTheme } from '../theme';
import { useArticleList } from '../hooks';
import ArticleList from '../components/ArticleList';
import { EmptyState, Header } from '../components/ui';

export default function SavedScreen() {
  const { colors } = useTheme();
  const data = useArticleList({ saved: true });
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title="Saved" subtitle={`${data.length} article${data.length === 1 ? '' : 's'}`} />
      <ArticleList
        data={data}
        empty={
          <EmptyState
            icon="bookmark-outline"
            title="Nothing saved yet"
            text="Tap the bookmark in an article, or long-press any story, to keep it here. Saved articles are available offline and are never deleted automatically."
          />
        }
      />
    </View>
  );
}
