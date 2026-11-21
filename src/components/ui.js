// Small shared UI pieces: header, icon button, feed icon, empty state, chips, sheets, prompt dialog.
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Icon from './Icon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { closeDialog, useDialog } from '../lib/dialog';

export function IconButton({ name, onPress, color, size = 24, disabled, badge, style }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      android_ripple={{ color: colors.chip, borderless: true, radius: 22 }}
      style={[styles.iconBtn, disabled && { opacity: 0.35 }, style]}
    >
      <Icon name={name} size={size} color={color || colors.text} />
      {badge ? (
        <View style={[styles.badge, { backgroundColor: colors.accent }]}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function Header({ title, subtitle, left, right, compact }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 10, backgroundColor: colors.bg }]}>
      {left ? <View style={styles.headerSide}>{left}</View> : null}
      <View style={{ flex: 1, paddingLeft: left ? 4 : 6 }}>
        <Text numberOfLines={1} style={[styles.headerTitle, compact && styles.headerTitleCompact, { color: colors.text }]}>
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={1} style={[styles.headerSub, { color: colors.sub }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View style={[styles.headerSide, { justifyContent: 'flex-end' }]}>{right}</View>
    </View>
  );
}

export function FeedIcon({ feed, size = 28, colors: given }) {
  const theme = useTheme();
  const colors = given || theme.colors;
  const [failed, setFailed] = useState(false);
  const uri = feed && feed.icon;
  useEffect(() => setFailed(false), [uri]);
  const radius = Math.round(size * 0.25);
  if (uri && !failed) {
    return (
      <Image
        source={{ uri }}
        onError={() => setFailed(true)}
        style={{ width: size, height: size, borderRadius: radius, backgroundColor: colors.chip }}
      />
    );
  }
  const letter = ((feed && feed.title) || '?').trim().charAt(0).toUpperCase();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: colors.accent,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#fff', fontWeight: '700', fontSize: size * 0.5 }}>{letter}</Text>
    </View>
  );
}

export function EmptyState({ icon = 'newspaper-outline', title, text, actions = [] }) {
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={38} color={colors.sub} />
      </View>
      <Text style={[styles.emptyTitle, { color: colors.text }]}>{title}</Text>
      {text ? <Text style={[styles.emptyText, { color: colors.sub }]}>{text}</Text> : null}
      <View style={{ marginTop: 18, gap: 10, alignSelf: 'stretch', paddingHorizontal: 24 }}>
        {actions.map((a) => (
          <Button key={a.label} label={a.label} onPress={a.onPress} secondary={a.secondary} icon={a.icon} />
        ))}
      </View>
    </View>
  );
}

export function Button({ label, onPress, secondary, secondaryBg, icon, loading, disabled, style }) {
  const { colors } = useTheme();
  const bg = secondary ? secondaryBg || colors.chip : colors.accent;
  const fg = secondary ? colors.text : '#fff';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      android_ripple={{ color: 'rgba(255,255,255,0.2)' }}
      style={[styles.button, { backgroundColor: bg, opacity: disabled ? 0.5 : 1 }, style]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Icon name={icon} size={18} color={fg} style={{ marginRight: 8 }} /> : null}
          <Text style={{ color: fg, fontWeight: '600', fontSize: 15 }}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

// Inline problem notice: quiet tinted surface, red only on the icon tile; text stays in normal ink colors.
export function Notice({ title, message, style }) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="alert"
      style={[
        {
          flexDirection: 'row',
          alignItems: 'flex-start',
          padding: 14,
          borderRadius: 20,
          backgroundColor: colors.dangerSoft,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.dangerLine,
        },
        style,
      ]}
    >
      <View style={{ width: 32, height: 32, borderRadius: 11, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
        <Icon name="cloud-offline-outline" size={17} color={colors.danger} />
      </View>
      <View style={{ flex: 1, paddingTop: title ? 1 : 6 }}>
        {title ? <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600', letterSpacing: -0.1 }}>{title}</Text> : null}
        {message ? (
          <Text style={{ color: title ? colors.sub : colors.text, fontSize: 13.5, lineHeight: 19, marginTop: title ? 2 : 0 }}>{message}</Text>
        ) : null}
      </View>
    </View>
  );
}

export function Chips({ items, value, onChange, style }) {
  const { colors } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.chipsScroll}
      contentContainerStyle={[{ paddingHorizontal: 16, gap: 8, paddingVertical: 8, alignItems: 'center' }, style]}
    >
      {items.map((it) => {
        const active = it.value === value;
        return (
          <Pressable
            key={String(it.value)}
            onPress={() => onChange(it.value)}
            style={[styles.chip, { backgroundColor: active ? colors.accent : colors.chip }]}
          >
            <Text numberOfLines={1} allowFontScaling={false} style={{ color: active ? '#fff' : colors.text, fontWeight: '600', fontSize: 14 }}>
              {it.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

// Full-screen wrapper for popups. It only dims the screen and reports taps that land outside the popup card
// (cards spread `swallowTouches` so taps on them never reach it). Layout of the children is untouched.
const swallowTouches = { onStartShouldSetResponder: () => true };

function Scrim({ onPress, color, children }) {
  return (
    <View style={{ flex: 1 }} onStartShouldSetResponder={() => true} onResponderRelease={onPress}>
      <View pointerEvents="none" style={[styles.backdrop, { backgroundColor: color }]} />
      {children}
    </View>
  );
}

export function Sheet({ visible, onClose, title, children }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Scrim color={colors.scrim} onPress={onClose}>
      <View {...swallowTouches} style={[styles.sheet, { backgroundColor: colors.sheet, paddingBottom: insets.bottom + 12 }]}>
        <View style={[styles.grabber, { backgroundColor: colors.sub }]} />
        {title ? (
          <Text numberOfLines={2} style={[styles.sheetTitle, { color: colors.sub }]}>
            {title}
          </Text>
        ) : null}
        <ScrollView bounces={false} style={{ maxHeight: 460 }}>
          {children}
        </ScrollView>
      </View>
      </Scrim>
    </Modal>
  );
}

export function ActionSheet({ visible, title, actions, onClose }) {
  const { colors } = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      {(actions || []).map((a) => (
        <Pressable
          key={a.label}
          android_ripple={{ color: colors.chip }}
          onPress={() => {
            onClose();
            setTimeout(() => a.onPress && a.onPress(), 60);
          }}
          style={styles.action}
        >
          <Icon name={a.icon || 'ellipse-outline'} size={21} color={a.destructive ? colors.danger : colors.sub} />
          <Text style={{ marginLeft: 16, fontSize: 16, color: a.destructive ? colors.danger : colors.text }}>
            {a.label}
          </Text>
        </Pressable>
      ))}
    </Sheet>
  );
}

export function PromptModal({ visible, title, initial = '', placeholder, submitLabel = 'Save', onSubmit, onClose }) {
  const { colors } = useTheme();
  const [value, setValue] = useState(initial);
  useEffect(() => {
    if (visible) setValue(initial);
  }, [visible, initial]);
  const submit = () => {
    const v = value.trim();
    if (!v) return;
    Keyboard.dismiss();
    onSubmit(v);
    onClose();
  };
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Scrim color={colors.scrim} onPress={onClose}>
      <View pointerEvents="box-none" style={styles.dialogWrap}>
        <View {...swallowTouches} style={[styles.dialog, { backgroundColor: colors.sheet }]}>
          <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 12 }}>{title}</Text>
          <TextInput
            value={value}
            onChangeText={setValue}
            placeholder={placeholder}
            placeholderTextColor={colors.sub}
            autoFocus
            onSubmitEditing={submit}
            returnKeyType="done"
            style={[styles.input, { color: colors.text, backgroundColor: colors.sheetChip }]}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
            <Button label="Cancel" secondary secondaryBg={colors.sheetChip} onPress={onClose} style={{ paddingHorizontal: 18 }} />
            <Button label={submitLabel} onPress={submit} style={{ paddingHorizontal: 18 }} />
          </View>
        </View>
      </View>
      </Scrim>
    </Modal>
  );
}

// Renders showAlert() dialogs using the app theme (mounted once in App.js).
export function DialogHost() {
  const { colors } = useTheme();
  const current = useDialog((s) => s.current);
  const buttons = current ? current.buttons : [];
  const cancel = buttons.find((b) => b.style === 'cancel');
  const press = (b) => {
    closeDialog();
    if (b.onPress) setTimeout(() => b.onPress(), 60);
  };
  // Tapping outside (or hardware back) acts like Cancel when there is one, otherwise just closes.
  const dismiss = () => (cancel ? press(cancel) : closeDialog());
  return (
    <Modal visible={!!current} transparent animationType="fade" statusBarTranslucent onRequestClose={dismiss}>
      <Scrim color={colors.scrim} onPress={dismiss}>
      <View pointerEvents="box-none" style={styles.alertWrap}>
        {current ? (
          <View {...swallowTouches} style={[styles.dialog, { backgroundColor: colors.sheet }]}>
            <Text style={{ color: colors.text, fontSize: 19, fontWeight: '600', letterSpacing: -0.3 }}>{current.title}</Text>
            {current.message ? (
              <Text style={{ color: colors.sub, fontSize: 15, lineHeight: 21, marginTop: 8 }}>{current.message}</Text>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
              {buttons.map((b, i) => {
                const destructive = b.style === 'destructive';
                const secondary = b.style === 'cancel';
                return (
                  <Pressable
                    key={i}
                    onPress={() => press(b)}
                    android_ripple={{ color: colors.chip }}
                    style={{
                      minHeight: 42,
                      paddingHorizontal: 20,
                      borderRadius: 999,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: destructive ? colors.danger : secondary ? colors.sheetChip : colors.accent,
                    }}
                  >
                    <Text style={{ color: secondary ? colors.text : '#fff', fontWeight: '600', fontSize: 15 }}>{b.text}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
      </View>
      </Scrim>
    </Modal>
  );
}

const styles = StyleSheet.create({
  iconBtn: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21 },
  badge: {
    position: 'absolute',
    top: 2,
    right: 0,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 10, minHeight: 64 },
  headerSide: { flexDirection: 'row', alignItems: 'center' },
  headerTitle: { fontSize: 30, fontWeight: '700', letterSpacing: -0.8 },
  headerTitleCompact: { fontSize: 20, letterSpacing: -0.3 },
  headerSub: { fontSize: 13, marginTop: 2 },
  empty: { alignItems: 'center', justifyContent: 'center', padding: 32, paddingTop: 72 },
  emptyTitle: { fontSize: 20, fontWeight: '600', marginTop: 20, textAlign: 'center', letterSpacing: -0.3 },
  emptyText: { fontSize: 14, marginTop: 6, textAlign: 'center', lineHeight: 20 },
  button: {
    minHeight: 50,
    borderRadius: 999,
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  // A horizontal ScrollView defaults to flexGrow/flexShrink 1, which stretches or squashes it inside a column layout.
  chipsScroll: { flexGrow: 0, flexShrink: 0 },
  chip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, flexShrink: 0 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 10,
    // No outline: a lighter surface, the dimmed scrim and a soft shadow separate the sheet from the page.
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 16,
  },
  grabber: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 12, opacity: 0.35 },
  sheetTitle: { fontSize: 13, paddingHorizontal: 24, paddingBottom: 10 },
  action: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, paddingVertical: 15 },
  dialogWrap: { flex: 1, justifyContent: 'flex-start', paddingTop: Platform.OS === 'ios' ? 120 : 100, paddingHorizontal: 24 },
  alertWrap: { flex: 1, justifyContent: 'center', paddingHorizontal: 28 },
  dialog: {
    borderRadius: 28,
    padding: 24,
    // No outline: a lighter surface, the dimmed scrim and a soft shadow separate the popup from the page.
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 24,
    elevation: 16,
  },
  input: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
});
