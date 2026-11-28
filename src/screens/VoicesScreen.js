// Voices and languages: choose which language read-aloud uses, pick a voice for each language, and jump to the phone's
// own screens to download or delete voices. Voices belong to the phone's speech engine, so they never add to the app's size.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, AppState, Platform, ScrollView, Text, View } from 'react-native';
import * as Speech from 'expo-speech';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStore } from '../store';
import { useTheme } from '../theme';
import Icon from '../components/Icon';
import { ActionSheet, Header, IconButton } from '../components/ui';
import { Row, Section } from '../components/SettingsList';
import { groupVoices, pickVoice, sampleFor } from '../lib/ttsLang';
import { loadVoices, openSystemSpeechSettings, openVoiceInstaller } from '../lib/voices';

const regionOf = (tag) => (String(tag || '').split(/[-_]/)[1] || '').toUpperCase();

// Voice names from the engine look like "en-us-x-iom-local": show something a person can tell apart.
function voiceLabel(v, i) {
  const bits = [`Voice ${i + 1}`];
  const region = regionOf(v.language);
  if (region) bits.push(region);
  if (v.quality === 'Enhanced') bits.push('enhanced');
  if (/network/i.test(String(v.identifier || v.name))) bits.push('needs internet');
  return bits.join(' · ');
}

const languageLabel = (g) => (g.native && g.native !== g.english ? `${g.english} · ${g.native}` : g.english);

export default function VoicesScreen() {
  const { colors } = useTheme();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const ttsLang = useStore((s) => s.settings.ttsLang) || 'auto';
  const ttsVoices = useStore((s) => s.settings.ttsVoices) || {};
  const rate = useStore((s) => s.settings.ttsRate) || 1;
  const setSetting = useStore((s) => s.setSetting);

  const [voices, setVoices] = useState(null); // null while loading
  const [sheetFor, setSheetFor] = useState(null); // language code whose voices are shown in the sheet

  const refresh = useCallback(async (force = false) => {
    const v = await loadVoices(force);
    setVoices(v);
  }, []);

  // Load on open, and again when the user comes back from the engine's install or settings screen.
  useEffect(() => {
    refresh(false);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') refresh(true);
    });
    return () => {
      sub.remove();
      Speech.stop();
    };
  }, [refresh]);

  const groups = useMemo(() => groupVoices(voices || []), [voices]);
  const sheetGroup = groups.find((g) => g.code === sheetFor) || null;

  const play = (code, voiceId) => {
    Speech.stop();
    const opts = { language: code, rate };
    if (voiceId) opts.voice = voiceId;
    Speech.speak(sampleFor(code), opts);
  };

  const chooseVoice = (code, voiceId) => {
    const next = { ...ttsVoices };
    if (voiceId) next[code] = voiceId;
    else delete next[code];
    setSetting('ttsVoices', next);
    play(code, voiceId || (pickVoice(voices || [], code) || {}).identifier);
  };

  const voiceSummary = (g) => {
    const chosen = ttsVoices[g.code] ? g.voices.findIndex((v) => v.identifier === ttsVoices[g.code]) : -1;
    const count = `${g.voices.length} ${g.voices.length === 1 ? 'voice' : 'voices'}`;
    return chosen >= 0 ? `${count} · using ${voiceLabel(g.voices[chosen], chosen)}` : `${count} · best available`;
  };

  const tick = <Icon name="checkmark" size={20} color={colors.accent} />;
  const androidOnly = Platform.OS === 'android';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title="Voices and languages" left={<IconButton name="chevron-back" onPress={() => navigation.goBack()} />} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <View style={{ marginTop: 14, marginHorizontal: 16, padding: 16, borderRadius: 24, backgroundColor: colors.card }}>
          <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>Voices live on your phone</Text>
          <Text style={{ color: colors.sub, fontSize: 13.5, lineHeight: 19, marginTop: 4 }}>
            Read-aloud uses your phone’s speech engine, so voices for any language never add to Rivulet’s size. Add the
            languages you read, and remove the ones you don’t, in the phone’s own speech settings.
          </Text>
        </View>

        <Section title="Reading language">
          <Row icon="globe-outline" label="Automatic" hint="Detects each article’s language and uses a matching voice" onPress={() => setSetting('ttsLang', 'auto')}>
            {ttsLang === 'auto' ? tick : <View style={{ width: 20 }} />}
          </Row>
          {groups.map((g) => (
            <Row key={g.code} label={languageLabel(g)} hint="Always read in this language" onPress={() => setSetting('ttsLang', g.code)}>
              {ttsLang === g.code ? tick : <View style={{ width: 20 }} />}
            </Row>
          ))}
        </Section>

        <Section title="Voices on this phone">
          {voices === null ? (
            <Row label="Looking for voices…">
              <ActivityIndicator color={colors.accent} />
            </Row>
          ) : groups.length === 0 ? (
            <Row label="No voices found" hint="Your phone’s speech engine didn’t list any. Download one below, then come back." />
          ) : (
            groups.map((g) => (
              <Row key={g.code} label={g.english} hint={voiceSummary(g)} onPress={() => setSheetFor(g.code)} />
            ))
          )}
        </Section>

        <Section title="Add or remove voices">
          <Row
            icon="cloud-download-outline"
            label="Download voices"
            hint={androidOnly ? 'Opens your speech engine’s voice-data screen' : 'Opens your phone’s settings'}
            onPress={() => openVoiceInstaller()}
          />
          <Row
            icon="settings-outline"
            label="Manage or delete voices"
            hint={androidOnly ? 'Opens Text-to-speech settings, where voices can be removed' : 'Voices are managed under Accessibility › Spoken Content'}
            onPress={() => openSystemSpeechSettings()}
          />
          <Row icon="refresh-outline" label="Refresh list" hint="Use after adding or removing a voice" onPress={() => refresh(true)} />
        </Section>

        <Text style={{ color: colors.sub, fontSize: 12.5, lineHeight: 18, marginHorizontal: 28, marginTop: 12 }}>
          Android and iOS only let a phone’s speech engine install or delete voices, so those two buttons open its screens.
          When you return, Rivulet updates this list by itself.
        </Text>
      </ScrollView>

      <ActionSheet
        visible={!!sheetGroup}
        title={sheetGroup ? `${sheetGroup.english} voices · tap to hear` : ''}
        onClose={() => setSheetFor(null)}
        actions={
          sheetGroup
            ? [
                { label: 'Best available (automatic)', icon: ttsVoices[sheetGroup.code] ? 'ellipse-outline' : 'checkmark', onPress: () => chooseVoice(sheetGroup.code, null) },
                ...sheetGroup.voices.map((v, i) => ({
                  label: voiceLabel(v, i),
                  icon: ttsVoices[sheetGroup.code] === v.identifier ? 'checkmark' : 'ellipse-outline',
                  onPress: () => chooseVoice(sheetGroup.code, v.identifier),
                })),
              ]
            : []
        }
      />
    </View>
  );
}
