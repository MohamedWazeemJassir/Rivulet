import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from './Icon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../theme';

const ICONS = {
  Home: 'home',
  Feeds: 'newspaper',
  Saved: 'bookmark',
  Settings: 'settings',
};

// The pill floats over the screen content, so tab screens add this much bottom padding to their scrollable
// content. It is 0 on screens that are not under the tab bar (e.g. pushed screens).
export const TAB_BAR_BASE = 64; // 44px tab + 2*6px pill padding + 8px top padding
export const TabBarSpaceContext = createContext(0);
export const useTabBarSpace = () => useContext(TabBarSpaceContext);

const DURATION = 240;
const TAB_SIZE = 48; // inactive tab = a 48x44 icon-only slot
const ICON_SIZE = 22;
const ICON_LEFT = (TAB_SIZE - ICON_SIZE) / 2; // icon stays put while the tab grows, so it never jumps
const LABEL_GAP = 8;
const LABEL_RIGHT = 16;

// One tab. Its focus progress (0..1) drives width, highlight and label opacity together from a single value,
// so nothing mounts/unmounts or re-lays out in separate steps while switching (that is what caused the shudder).
// The active width is the *measured* label width, so the highlight hugs its content and can never run
// over the neighbouring tab's icon/label.
function TabItem({ focused, icon, label, badge, colors, onPress, onLongPress, accessibilityLabel }) {
  const p = useRef(new Animated.Value(focused ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(p, { toValue: focused ? 1 : 0, duration: DURATION, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [focused, p]);

  const [labelW, setLabelW] = useState(Math.ceil(String(label).length * 8.5));
  const activeW = ICON_LEFT + ICON_SIZE + LABEL_GAP + labelW + LABEL_RIGHT;
  const width = p.interpolate({ inputRange: [0, 1], outputRange: [TAB_SIZE, activeW] });
  const labelOpacity = p.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 0, 1] });

  return (
    <Animated.View style={[styles.tabWrap, { width }]}>
      {/* Invisible copy of the label, only used to measure its real width. */}
      <Text
        pointerEvents="none"
        style={[styles.label, styles.measure]}
        allowFontScaling={false}
        onLayout={(e) => {
          const w = Math.ceil(e.nativeEvent.layout.width);
          if (w && w !== labelW) setLabelW(w);
        }}
      >
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityState={focused ? { selected: true } : {}}
        accessibilityLabel={accessibilityLabel ?? label}
        onPress={onPress}
        onLongPress={onLongPress}
        hitSlop={4}
        style={styles.tab}
      >
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.highlight, { backgroundColor: colors.accent, opacity: p }]} />
        <View>
          <Icon name={icon} size={ICON_SIZE} color={focused ? '#fff' : colors.sub} />
          {badge != null && badge !== '' && (
            <View
              style={[
                styles.badge,
                focused ? { backgroundColor: '#fff', borderColor: colors.accent } : { backgroundColor: colors.accent, borderColor: colors.card },
              ]}
            >
              <Text style={[styles.badgeText, { color: focused ? colors.accent : '#fff' }]} allowFontScaling={false}>
                {badge}
              </Text>
            </View>
          )}
        </View>
        <Animated.Text style={[styles.label, { opacity: labelOpacity }]} numberOfLines={1} allowFontScaling={false}>
          {label}
        </Animated.Text>
      </Pressable>
    </Animated.View>
  );
}

// Floating pill tab bar: icons only, and the active tab expands into a highlighted pill with its name.
// It stays in the layout flow (not absolutely positioned) so screen content is never hidden behind it.
export default function TabBar({ state, descriptors, navigation }) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <View
        style={[
          styles.pill,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            shadowOpacity: isDark ? 0.5 : 0.12,
          },
        ]}
      >
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const focused = state.index === index;
          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
          };
          return (
            <TabItem
              key={route.key}
              focused={focused}
              icon={ICONS[route.name] || 'ellipse'}
              label={options.title ?? route.name}
              badge={options.tabBarBadge}
              colors={colors}
              accessibilityLabel={options.tabBarAccessibilityLabel}
              onPress={onPress}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 8, alignItems: 'center', backgroundColor: 'transparent' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center', // shrink-wrap the tabs instead of spanning the screen
    padding: 6,
    gap: 4,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 14,
    elevation: 8,
  },
  tabWrap: { height: 44, borderRadius: 999, overflow: 'hidden' },
  measure: { position: 'absolute', opacity: 0, left: -1000, top: 0 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: LABEL_GAP, paddingLeft: ICON_LEFT, borderRadius: 999, overflow: 'hidden' },
  highlight: { borderRadius: 999 },
  label: { color: '#fff', fontSize: 14, fontWeight: '600' },
  badge: {
    position: 'absolute',
    top: -6,
    right: -9,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 3,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 9, fontWeight: '700' },
});
