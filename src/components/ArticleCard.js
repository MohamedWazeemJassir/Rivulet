import React, { memo } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from './Icon';
import { timeAgo } from '../lib/time';
import { FeedIcon } from './ui';

function ArticleCard({ article, feed, layout, colors, onPress, onLongPress }) {
  const source = (feed && feed.title) || article.source || '';
  const dim = article.read ? 0.55 : 1;
  const meta = (
    <View style={styles.meta}>
      {!article.read ? <View style={[styles.dot, { backgroundColor: colors.accent }]} /> : null}
      <FeedIcon feed={feed || { title: source }} size={16} colors={colors} />
      <Text numberOfLines={1} style={[styles.metaText, { color: colors.sub, flexShrink: 1 }]}>
        {source}
      </Text>
      <Text style={[styles.metaText, { color: colors.sub }]}> · {timeAgo(article.published)}</Text>
      {article.saved ? <Icon name="bookmark" size={13} color={colors.accent} style={{ marginLeft: 6 }} /> : null}
    </View>
  );

  if (layout === 'titles') {
    return (
      <Pressable
        onPress={() => onPress(article)}
        onLongPress={() => onLongPress(article)}
        android_ripple={{ color: colors.chip }}
        style={[styles.titleRow, { backgroundColor: colors.card, opacity: dim }]}
      >
        {meta}
        <Text numberOfLines={2} style={[styles.titleSmall, { color: colors.text }]}>
          {article.title}
        </Text>
      </Pressable>
    );
  }

  if (layout === 'magazine') {
    return (
      <Pressable
        onPress={() => onPress(article)}
        onLongPress={() => onLongPress(article)}
        android_ripple={{ color: colors.chip }}
        style={[styles.magRow, { backgroundColor: colors.card, opacity: dim }]}
      >
        <View style={{ flex: 1, paddingRight: article.image ? 12 : 0 }}>
          {meta}
          <Text numberOfLines={3} style={[styles.title, { color: colors.text }]}>
            {article.title}
          </Text>
          {article.summary ? (
            <Text numberOfLines={2} style={[styles.summary, { color: colors.sub }]}>
              {article.summary}
            </Text>
          ) : null}
        </View>
        {article.image ? (
          <Image source={{ uri: article.image }} resizeMethod="resize" fadeDuration={120} style={[styles.thumb, { backgroundColor: colors.chip }]} />
        ) : null}
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={() => onPress(article)}
      onLongPress={() => onLongPress(article)}
      android_ripple={{ color: colors.chip }}
      style={[styles.card, { backgroundColor: colors.card, opacity: dim }]}
    >
      {article.image ? (
        <Image source={{ uri: article.image }} resizeMethod="resize" fadeDuration={120} style={[styles.hero, { backgroundColor: colors.chip }]} />
      ) : null}
      <View style={{ padding: 18 }}>
        {meta}
        <Text numberOfLines={3} style={[styles.title, { color: colors.text }]}>
          {article.title}
        </Text>
        {article.summary ? (
          <Text numberOfLines={3} style={[styles.summary, { color: colors.sub }]}>
            {article.summary}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, marginVertical: 7, borderRadius: 22, overflow: 'hidden' },
  hero: { width: '100%', aspectRatio: 16 / 9 },
  meta: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  dot: { width: 7, height: 7, borderRadius: 4, marginRight: 6 },
  metaText: { fontSize: 12, marginLeft: 6 },
  title: { fontSize: 18, fontWeight: '600', lineHeight: 24, letterSpacing: -0.3 },
  titleSmall: { fontSize: 16, fontWeight: '600', lineHeight: 22, letterSpacing: -0.2 },
  summary: { fontSize: 14, lineHeight: 21, marginTop: 8 },
  magRow: { flexDirection: 'row', marginHorizontal: 16, marginVertical: 5, padding: 16, borderRadius: 22 },
  thumb: { width: 92, height: 92, borderRadius: 16 },
  titleRow: { marginHorizontal: 16, marginVertical: 4, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 18 },
});

export default memo(ArticleCard);
