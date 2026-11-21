import React, { useDeferredValue, useState } from 'react';
import { TextInput, View } from 'react-native';
import Icon from '../components/Icon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { useArticleList } from '../hooks';
import ArticleList from '../components/ArticleList';
import { EmptyState, IconButton } from '../components/ui';

export default function SearchScreen({ navigation }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);
  const data = useArticleList({ query: deferred || '\u0000' });

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: insets.top + 10, paddingHorizontal: 12, paddingBottom: 10 }}>
        <IconButton name="chevron-back" onPress={() => navigation.goBack()} />
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.chip,
            borderRadius: 999,
            paddingHorizontal: 16,
            height: 46,
            marginLeft: 4,
          }}
        >
          <Icon name="search" size={18} color={colors.sub} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder="Search articles and feeds"
            placeholderTextColor={colors.sub}
            returnKeyType="search"
            style={{ flex: 1, marginLeft: 8, color: colors.text, fontSize: 16, paddingVertical: 0 }}
          />
          {query ? <Icon name="close-circle" size={18} color={colors.sub} onPress={() => setQuery('')} /> : null}
        </View>
      </View>
      <ArticleList
        data={data}
        empty={
          <EmptyState
            icon="search-outline"
            title={query ? 'No matches' : 'Search your articles'}
            text={query ? 'Try a different word.' : 'Looks through titles, summaries and feed names.'}
          />
        }
      />
    </View>
  );
}
