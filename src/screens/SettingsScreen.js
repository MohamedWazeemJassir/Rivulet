import React, { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import Icon from '../components/Icon';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../store';
import { showAlert } from '../lib/dialog';
import ExportDialog from '../components/ExportDialog';
import { langName } from '../lib/ttsLang';
import { disableNotifications, enableNotifications } from '../lib/notify';
import { ACCENTS, useTheme } from '../theme';
import { Button, Header } from '../components/ui';
import { useTabBarSpace } from '../components/TabBar';
import { Row, Section } from '../components/SettingsList';
import { VERSION } from '../lib/appInfo';

function Segmented({ value, options, onChange, fill }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: colors.chip, borderRadius: 999, padding: 3, flexShrink: 0, ...(fill ? { alignSelf: 'stretch' } : null) }}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            style={{ paddingHorizontal: 12, paddingVertical: fill ? 10 : 7, borderRadius: 999, alignItems: 'center', backgroundColor: active ? colors.accent : 'transparent', ...(fill ? { flex: 1 } : null) }}
          >
            <Text numberOfLines={1} style={{ color: active ? '#fff' : colors.sub, fontSize: 13, fontWeight: '600' }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// A setting with a full-width choice bar under its title, and a short note at the bottom.
function ChoiceRow({ icon, label, desc, value, options, onChange, notes, last }) {
  const { colors } = useTheme();
  return (
    <>
      <View style={{ flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 14 }}>
        <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center', marginRight: 14 }}>
          <Icon name={icon} size={18} color={colors.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '500' }}>{label}</Text>
          <Text style={{ color: colors.sub, fontSize: 12.5, lineHeight: 17, marginTop: 3 }}>{desc}</Text>
          <View style={{ marginTop: 12 }}>
            <Segmented fill value={value} options={options} onChange={onChange} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: 12 }}>
            <Icon name="information-circle-outline" size={15} color={colors.sub} />
            <View style={{ flex: 1, marginLeft: 8 }}>
              {notes.map((n) => (
                <Text key={n} style={{ color: colors.sub, fontSize: 12.5, lineHeight: 17 }}>{n}</Text>
              ))}
            </View>
          </View>
        </View>
      </View>
      {last ? null : <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 64 }} />}
    </>
  );
}

function ToggleRow({ label, hint, value, onChange, icon, last }) {
  const { colors } = useTheme();
  return (
    <Row label={label} hint={hint} icon={icon} last={last}>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.accent, false: colors.outline }}
        thumbColor="#fff"
        ios_backgroundColor={colors.outline}
      />
    </Row>
  );
}

export default function SettingsScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const navigation = useNavigation();
  const settings = useStore((s) => s.settings);
  const setSetting = useStore((s) => s.setSetting);
  const lastRefresh = useStore((s) => s.lastRefresh);
  const refreshing = useStore((s) => s.refreshing);
  const feedCount = useStore((s) => s.feeds.length);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [exportInfo, setExportInfo] = useState(null); // { json, count, name } while the export popup is open

  const runImport = (text) => {
    try {
      const r = useStore.getState().importOpml(text);
      showAlert(
        'Import complete',
        `Added ${r.added} feed${r.added === 1 ? '' : 's'}` + (r.skipped ? ` (${r.skipped} already followed)` : '') + '. Articles are loading in the background.'
      );
    } catch (e) {
      showAlert('Import failed', e.message);
    }
  };

  const pickFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
      if (res.canceled || !res.assets || !res.assets[0]) return;
      const text = await (await fetch(res.assets[0].uri)).text();
      runImport(text);
    } catch (e) {
      showAlert('Could not read file', e.message);
    }
  };

  const exportOpml = async () => {
    if (!feedCount) return showAlert('Nothing to export', 'Follow some feeds first.');
    try {
      await Share.share({ title: 'rivulet-subscriptions.opml', message: useStore.getState().exportOpml() });
    } catch {
      /* dismissed */
    }
  };

  // Save the JSON straight into a folder the user picks (Downloads, Documents, an SD card...). Android's folder picker
  // grants access to just that folder, so no storage permission is needed.
  const saveSavedToFolder = async (json, name) => {
    try {
      const dir = await Directory.pickDirectoryAsync();
      const file = dir.createFile(name, 'application/json');
      file.write(json);
      showAlert('Saved', `${name} was saved in “${dir.name}”.`);
    } catch (e) {
      const msg = String((e && e.message) || e);
      if (/cancel|dismiss|abort/i.test(msg)) return; // closed the folder picker
      showAlert('Could not save the file', `${msg}\n\nTry “Share” instead, or pick a different folder.`);
    }
  };

  const shareSaved = async (json, name) => {
    try {
      // Written to a file (not shared as text) so large libraries with offline article text don't hit share-size limits.
      const file = new File(Paths.cache, name);
      if (file.exists) file.delete();
      file.create();
      file.write(json);
      if (!(await Sharing.isAvailableAsync())) return showAlert('Sharing is not available', 'This device cannot open the share sheet.');
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Export saved articles' });
    } catch (e) {
      showAlert('Export failed', e.message);
    }
  };

  const exportSaved = () => {
    try {
      const { json, count } = useStore.getState().exportSaved();
      if (!count) return showAlert('Nothing to export', 'Save some articles first, then export them here.');
      const d = new Date().toISOString();
      const name = `saved-articles-${d.slice(0, 10)}-${d.slice(11, 16).replace(':', '')}.json`;
      setExportInfo({ json, count, name });
    } catch (e) {
      showAlert('Export failed', e.message);
    }
  };

  const importSaved = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
      if (res.canceled || !res.assets || !res.assets[0]) return;
      const text = await (await fetch(res.assets[0].uri)).text();
      const r = useStore.getState().importSaved(text);
      const parts = [];
      if (r.added) parts.push(`${r.added} new`);
      if (r.marked) parts.push(`${r.marked} already in your library, now saved`);
      if (r.already) parts.push(`${r.already} already saved`);
      if (r.invalid) parts.push(`${r.invalid} skipped (unreadable)`);
      showAlert('Import complete', parts.length ? parts.join(', ') + '.' : 'The file had no articles.');
    } catch (e) {
      showAlert('Import failed', e.message);
    }
  };

  const confirm = (title, message, label, fn, destructive = true) =>
    showAlert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: label, style: destructive ? 'destructive' : 'default', onPress: fn },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title="Settings" />
      <ScrollView contentContainerStyle={{ paddingBottom: tabSpace + 24 }}>
        <Section title="Appearance">
          <Row icon="contrast-outline" label="Theme">
            <Segmented
              value={settings.theme}
              onChange={(v) => setSetting('theme', v)}
              options={[
                { value: 'system', label: 'Auto' },
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
              ]}
            />
          </Row>
          <Row icon="color-palette-outline" label="Accent color">
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {Object.entries(ACCENTS).map(([k, c]) => (
                <Pressable
                  key={k}
                  onPress={() => setSetting('accent', k)}
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 13,
                    backgroundColor: c,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: settings.accent === k ? 2.5 : 0,
                    borderColor: colors.card,
                    shadowColor: c,
                    elevation: settings.accent === k ? 3 : 0,
                  }}
                >
                  {settings.accent === k ? <Icon name="checkmark" size={14} color="#fff" /> : null}
                </Pressable>
              ))}
            </View>
          </Row>
          {Platform.OS === 'android' ? (
            <ToggleRow
              icon="apps-outline"
              label="Match app icon to accent"
              hint="Changes the launcher icon colour. Some launchers briefly refresh or move the shortcut."
              value={settings.matchIcon}
              onChange={(v) => setSetting('matchIcon', v)}
            />
          ) : null}
          <Row icon="grid-outline" label="Article layout">
            <Segmented
              value={settings.layout}
              onChange={(v) => setSetting('layout', v)}
              options={[
                { value: 'cards', label: 'Cards' },
                { value: 'magazine', label: 'List' },
                { value: 'titles', label: 'Titles' },
              ]}
            />
          </Row>
          <Row icon="text-outline" label="Reader text size">
            <Segmented
              value={settings.fontSize}
              onChange={(v) => setSetting('fontSize', v)}
              options={[
                { value: 15, label: 'S' },
                { value: 18, label: 'M' },
                { value: 20, label: 'L' },
                { value: 23, label: 'XL' },
              ]}
            />
          </Row>
        </Section>

        <Section title="Reading">
          <Row icon="open-outline" label="Open articles in">
            <Segmented
              value={settings.openIn}
              onChange={(v) => setSetting('openIn', v)}
              options={[
                { value: 'reader', label: 'Reader' },
                { value: 'browser', label: 'Browser' },
              ]}
            />
          </Row>
          <Row
            icon="volume-high-outline"
            label="Voices and languages"
            hint={settings.ttsLang && settings.ttsLang !== 'auto' ? `Read aloud in ${langName(settings.ttsLang).english}` : 'Read aloud: language detected automatically'}
            onPress={() => navigation.navigate('Voices')}
          />
          <ToggleRow icon="checkmark-done-outline" label="Mark as read when opened" value={settings.markReadOnOpen} onChange={(v) => setSetting('markReadOnOpen', v)} />
          <ToggleRow icon="mail-unread-outline" label="Start Today on Unread" hint="Otherwise starts on All" value={settings.hideRead} onChange={(v) => setSetting('hideRead', v)} />
          <ToggleRow icon="swap-vertical-outline" label="Oldest first" value={settings.oldestFirst} onChange={(v) => setSetting('oldestFirst', v)} />
        </Section>

        <Section title="Sync">
          <ToggleRow icon="flash-outline" label="Refresh on launch" hint="Also refreshes when you return after a while" value={settings.refreshOnLaunch} onChange={(v) => setSetting('refreshOnLaunch', v)} />
          <ChoiceRow
            icon="layers-outline"
            label="Articles per feed"
            desc="Choose how many recent articles to keep on your device."
            value={settings.maxPerFeed}
            onChange={(v) => setSetting('maxPerFeed', v)}
            options={[
              { value: 30, label: '30' },
              { value: 60, label: '60' },
              { value: 100, label: '100' },
              { value: 200, label: '200' },
            ]}
            notes={['Load older articles from individual feeds when needed.']}
          />
          <Row
            icon="refresh-outline"
            label={refreshing ? 'Refreshing…' : 'Refresh all feeds now'}
            hint={lastRefresh ? `Last refreshed ${new Date(lastRefresh).toLocaleString()}` : 'Not refreshed yet'}
            onPress={() => !refreshing && useStore.getState().refreshAll()}
          />
        </Section>

        <Section title="Notifications">
          <ToggleRow
            icon="notifications-outline"
            label="New article alerts"
            hint="Checks your feeds in the background about every 30 minutes or less often, as Android allows. Long-press a feed to mute it."
            value={!!settings.notify}
            onChange={async (v) => {
              if (!v) {
                setSetting('notify', false);
                disableNotifications();
                return;
              }
              const r = await enableNotifications();
              if (r.ok) setSetting('notify', true);
              else {
                showAlert(
                  'Notifications are off',
                  r.reason === 'denied'
                    ? 'Allow notifications for Rivulet in your phone’s settings, then turn this on again.'
                    : 'Could not set up alerts on this device.'
                );
              }
            }}
          />
          <ChoiceRow
            icon="notifications-outline"
            label="Notification grouping"
            desc="Choose how new article notifications are displayed."
            value={settings.notifyMode === 'grouped' ? 'grouped' : 'each'}
            onChange={(v) => setSetting('notifyMode', v)}
            options={[
              { value: 'each', label: 'Separate' },
              { value: 'grouped', label: 'Combined' },
            ]}
            notes={['Separate: One notification per article (summary after 8).', 'Combined: One notification for all new articles.']}
          />
          <ToggleRow
            icon="cloud-download-outline"
            label="Check for new versions"
            hint="Once a day, looks on GitHub for a newer Rivulet release and offers the download."
            value={settings.updateCheck !== false}
            onChange={(v) => setSetting('updateCheck', v)}
          />
        </Section>

        <Section title="Subscriptions">
          <Row icon="document-attach-outline" label="Import OPML file" hint="Move your feeds over from another reader" onPress={pickFile} />
          <Row icon="clipboard-outline" label="Import OPML from pasted text" onPress={() => setPasteOpen(true)} />
          <Row icon="share-outline" label="Export subscriptions (OPML)" onPress={exportOpml} />
        </Section>

        <Section title="Saved articles">
          <Row icon="download-outline" label="Export saved articles (JSON)" hint="Save a Feeder-compatible JSON file (with offline text) to a folder, or share it" onPress={exportSaved} />
          <Row icon="cloud-upload-outline" label="Import saved articles (JSON)" hint="Adds to what you have, nothing is overwritten" onPress={importSaved} />
        </Section>

        <Section title="Data">
          <Row
            icon="checkmark-done-outline"
            label="Mark everything as read"
            onPress={() => confirm('Mark everything as read?', 'All articles in every feed will be marked as read.', 'Mark read', () => useStore.getState().markEverythingRead(), false)}
          />
          <Row
            icon="trash-outline"
            label="Clear read articles"
            hint="Saved articles are kept"
            onPress={() =>
              confirm('Clear read articles?', 'Read articles will be removed from this device.', 'Clear', () => {
                const n = useStore.getState().clearReadArticles();
                showAlert('Done', `Removed ${n} article${n === 1 ? '' : 's'}.`);
              })
            }
          />
          <Row
            icon="trash-bin-outline"
            destructive
            label="Delete all data"
            hint="Removes every feed, folder and saved article"
            onPress={() => confirm('Delete all data?', 'This cannot be undone. Export your subscriptions first if you want a backup.', 'Delete everything', () => useStore.getState().resetAll())}
          />
        </Section>

        <Section title="Support">
          <Row icon="information-circle-outline" label="About" hint={`Version ${VERSION}`} onPress={() => navigation.navigate('About')} />
        </Section>
      </ScrollView>

      <ExportDialog
        info={exportInfo}
        onClose={() => setExportInfo(null)}
        onSave={() => exportInfo && saveSavedToFolder(exportInfo.json, exportInfo.name)}
        onShare={() => exportInfo && shareSaved(exportInfo.json, exportInfo.name)}
      />
      <Modal visible={pasteOpen} animationType="slide" onRequestClose={() => setPasteOpen(false)}>
        <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 16, padding: 20 }}>
          <Text style={{ color: colors.text, fontSize: 26, fontWeight: '700', letterSpacing: -0.6, marginBottom: 6 }}>Paste OPML</Text>
          <Text style={{ color: colors.sub, marginBottom: 12 }}>Paste the full contents of your .opml / .xml export.</Text>
          <TextInput
            value={pasteText}
            onChangeText={setPasteText}
            multiline
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="<opml version=…"
            placeholderTextColor={colors.sub}
            style={{
              flex: 1,
              textAlignVertical: 'top',
              backgroundColor: colors.chip,
              color: colors.text,
              borderRadius: 20,
              padding: 16,
              fontFamily: 'monospace',
              fontSize: 12,
            }}
          />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12, paddingBottom: insets.bottom }}>
            <Button label="Cancel" secondary style={{ flex: 1 }} onPress={() => setPasteOpen(false)} />
            <Button
              label="Import"
              style={{ flex: 1 }}
              disabled={!pasteText.trim()}
              onPress={() => {
                setPasteOpen(false);
                runImport(pasteText);
                setPasteText('');
              }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}
