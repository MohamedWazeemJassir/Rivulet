import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';

import { useStore } from '../store';
import { useTheme } from '../theme';

// Launch screen shown over the app on a cold start. The app underneath is already mounted and showing
// cached articles, so this only delays interaction by MIN_MS (or until the launch refresh is done, max MAX_MS).
// Minimal on purpose: logo tile, name, thin progress line. Everything coloured follows the accent setting.
const MIN_MS = 700;
const MAX_MS = 2500;
const FADE_MS = 250;

// Matches the native splash background so the hand-off from the system splash is seamless.
const BG = '#02090B';

const MARK = require('../../assets/logo-mark.png'); // white glyph on transparent; tinted at render time

export default function LoadingScreen({ onDone }) {
  const { accent } = useTheme();
  const { width, height } = useWindowDimensions();
  const refreshing = useStore((s) => s.refreshing);
  const done = useStore((s) => s.refreshDone);
  const total = useStore((s) => s.refreshTotal);

  const [minElapsed, setMinElapsed] = useState(false);
  const [maxElapsed, setMaxElapsed] = useState(false);
  const sawRefresh = useRef(false);
  if (refreshing) sawRefresh.current = true;

  const logoIn = useRef(new Animated.Value(0)).current;
  const textIn = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(0)).current;
  const fadeOut = useRef(new Animated.Value(1)).current;

  // Timers: minimum on-screen time, and a hard cap so a slow network never holds the app hostage.
  useEffect(() => {
    const a = setTimeout(() => setMinElapsed(true), MIN_MS);
    const b = setTimeout(() => setMaxElapsed(true), MAX_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []);

  // Entrance, staggered: logo -> name/status.
  useEffect(() => {
    Animated.stagger(80, [
      Animated.timing(logoIn, { toValue: 1, duration: 350, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(textIn, { toValue: 1, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [logoIn, textIn]);

  // Progress: fills over the minimum time, then follows the real feed count while refreshing. It only ever moves
  // forward (the target never drops below what was already reached), so the bar can't jump backwards.
  const reached = useRef(0);
  useEffect(() => {
    let target;
    if (total > 0 && sawRefresh.current) target = refreshing ? 0.6 + 0.37 * (done / total) : 1;
    else target = minElapsed ? 1 : 0.6;
    target = Math.max(reached.current, target);
    reached.current = target;
    Animated.timing(progress, {
      toValue: target,
      duration: target === 1 ? 260 : total > 0 ? 320 : MIN_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [refreshing, done, total, minElapsed, progress]);

  // Leave when the minimum has passed and the launch refresh (if any) finished, or at the cap.
  const finished = (minElapsed && !refreshing) || maxElapsed;
  useEffect(() => {
    if (!finished) return undefined;
    const t = setTimeout(() => {
      Animated.timing(fadeOut, { toValue: 0, duration: FADE_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => onDone && onDone());
    }, 120); // let the bar reach 100% first
    return () => clearTimeout(t);
  }, [finished, fadeOut, onDone]);

  const tile = Math.min(Math.round(width * 0.26), 112);
  const barW = Math.round(width * 0.34);
  const fillX = progress.interpolate({ inputRange: [0, 1], outputRange: [-barW, 0] });
  const rise = (v, px) => ({
    opacity: v,
    transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [px, 0] }) }],
  });
  const status = refreshing ? 'Refreshing feeds…' : 'Getting things ready…';

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.root, { opacity: fadeOut }]} accessibilityLabel="Loading Rivulet">
      <StatusBar style="light" />
      <View style={[styles.column, { top: height * 0.34 }]}>
        <Animated.View
          style={{
            opacity: logoIn,
            transform: [{ scale: logoIn.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }],
          }}
        >
          <View style={{ width: tile, height: tile, borderRadius: tile * 0.28, backgroundColor: accent, alignItems: 'center', justifyContent: 'center' }}>
            <Image source={MARK} style={{ width: tile * 0.56, height: tile * 0.56, tintColor: '#FFFFFF' }} resizeMode="contain" />
          </View>
        </Animated.View>

        <Animated.View style={[{ alignItems: 'center', marginTop: 22 }, rise(textIn, 10)]}>
          <Text allowFontScaling={false} style={styles.title}>
            Rivulet
          </Text>
        </Animated.View>

        <Animated.View style={[{ alignItems: 'center', marginTop: 44 }, rise(textIn, 10)]}>
          <View style={[styles.track, { width: barW }]}>
            <Animated.View style={[styles.fill, { width: barW, backgroundColor: accent, transform: [{ translateX: fillX }] }]} />
          </View>
          <Text allowFontScaling={false} style={styles.status}>
            {status}
          </Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: BG, overflow: 'hidden', zIndex: 100, elevation: 100 },
  column: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  title: { color: '#FFFFFF', fontSize: 34, fontWeight: '700', letterSpacing: -0.5 },
  track: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
  status: { color: '#8E9AA0', fontSize: 13, marginTop: 14 },
});
