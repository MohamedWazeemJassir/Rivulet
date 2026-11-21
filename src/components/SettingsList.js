// Grouped, rounded settings list used by Settings and About.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from './Icon';
import { useTheme } from '../theme';

export function Section({ title, children }) {
  const { colors } = useTheme();
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={{ marginTop: 26, paddingHorizontal: 16 }}>
      <Text style={{ color: colors.sub, fontSize: 13, fontWeight: '600', marginLeft: 12, marginBottom: 8 }}>{title}</Text>
      <View style={{ backgroundColor: colors.card, borderRadius: 24, overflow: 'hidden' }}>
        {items.map((c, i) => React.cloneElement(c, { last: i === items.length - 1 }))}
      </View>
    </View>
  );
}


export function Row({ label, hint, children, onPress, icon, destructive, last }) {
  const { colors } = useTheme();
  const tone = destructive ? colors.danger : colors.accent;
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 13, minHeight: 60 }}>
      {icon ? (
        <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: destructive ? colors.dangerSoft : colors.chip, alignItems: 'center', justifyContent: 'center', marginRight: 14 }}>
          <Icon name={icon} size={18} color={tone} />
        </View>
      ) : null}
      <View style={{ flex: 1, paddingRight: 10 }}>
        <Text style={{ color: destructive ? colors.danger : colors.text, fontSize: 16, fontWeight: '500' }}>{label}</Text>
        {hint ? <Text style={{ color: colors.sub, fontSize: 12.5, lineHeight: 17, marginTop: 3 }}>{hint}</Text> : null}
      </View>
      {children}
      {onPress && !children ? <Icon name="chevron-forward" size={16} color={colors.outline} /> : null}
    </View>
  );
  return (
    <>
      {onPress ? (
        <Pressable onPress={onPress} android_ripple={{ color: colors.chip }}>
          {body}
        </Pressable>
      ) : (
        body
      )}
      {last ? null : <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: icon ? 64 : 16 }} />}
    </>
  );
}
