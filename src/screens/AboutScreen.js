// About page: app identity, version, project links, privacy notes and open-source credits.
import React from 'react';
import { Image, Linking, ScrollView, Share, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { showAlert } from '../lib/dialog';
import { ISSUES_URL, RELEASES_URL, REPO_URL, VERSION } from '../lib/appInfo';
import { useTheme } from '../theme';
import { Header, IconButton } from '../components/ui';
import { Row, Section } from '../components/SettingsList';

const MARK = require('../../assets/logo-mark.png'); // white glyph on transparent; the tile behind it is the accent colour

// Libraries Rivulet is built with. All are MIT-licensed; the full licence texts live in each project's repository.
const LIBRARIES = [
  { name: 'React Native', url: 'https://github.com/facebook/react-native' },
  { name: 'Expo', url: 'https://github.com/expo/expo' },
  { name: 'React Navigation', url: 'https://github.com/react-navigation/react-navigation' },
  { name: 'React Native Screens', url: 'https://github.com/software-mansion/react-native-screens' },
  { name: 'Safe Area Context', url: 'https://github.com/AppAndFlow/react-native-safe-area-context' },
  { name: 'React Native WebView', url: 'https://github.com/react-native-webview/react-native-webview' },
  { name: 'Zustand', url: 'https://github.com/pmndrs/zustand' },
  { name: 'fast-xml-parser', url: 'https://github.com/NaturalIntelligence/fast-xml-parser' },
  { name: 'fflate', url: 'https://github.com/101arrowz/fflate' },
  { name: 'Feather icons', url: 'https://github.com/feathericons/feather' },
];

const openLink = (url) => Linking.openURL(url).catch(() => showAlert('Couldn’t open the link', url));

export default function AboutScreen() {
  const { colors, accent } = useTheme();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const TILE = 88;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title="About" left={<IconButton name="chevron-back" onPress={() => navigation.goBack()} />} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        {/* Identity */}
        <View style={{ alignItems: 'center', paddingTop: 20, paddingHorizontal: 24 }}>
          <View style={{ width: TILE, height: TILE, borderRadius: TILE * 0.28, backgroundColor: accent, alignItems: 'center', justifyContent: 'center' }}>
            <Image source={MARK} style={{ width: TILE * 0.56, height: TILE * 0.56, tintColor: '#FFFFFF' }} resizeMode="contain" />
          </View>
          <Text style={{ color: colors.text, fontSize: 26, fontWeight: '700', letterSpacing: -0.4, marginTop: 16 }}>Rivulet</Text>
          <Text style={{ color: colors.sub, fontSize: 14.5, marginTop: 4, textAlign: 'center' }}>A free, open RSS reader</Text>
          <View style={{ marginTop: 12, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, backgroundColor: colors.chip }}>
            <Text style={{ color: colors.sub, fontSize: 12.5, fontWeight: '600' }}>Version {VERSION}</Text>
          </View>
        </View>

        <Section title="Project">
          <Row icon="logo-github" label="Source code" hint="github.com/MohamedWazeemJassir/Rivulet" onPress={() => openLink(REPO_URL)} />
          <Row icon="cloud-download-outline" label="Releases" hint="Download the latest version" onPress={() => openLink(RELEASES_URL)} />
          <Row icon="bug-outline" label="Report a problem or suggest a feature" onPress={() => openLink(ISSUES_URL)} />
          <Row
            icon="share-social-outline"
            label="Share Rivulet"
            onPress={() => Share.share({ message: `Rivulet, a free, open RSS reader for Android.\n${REPO_URL}` }).catch(() => {})}
          />
        </Section>

        <Section title="Privacy">
          <Row icon="lock-closed-outline" label="No account, ads or tracking" hint="Your feeds, articles and settings are stored only on this device." />
          <Row
            icon="globe-outline"
            label="What goes over the network"
            hint="Rivulet connects to the sites you follow and the articles you open. Feed icons come from Google’s favicon service, which sees only the site’s domain."
          />
          <Row icon="notifications-outline" label="Alerts are local" hint="New-article alerts are worked out on your phone by checking your feeds. No server is involved." />
        </Section>

        <Section title="Built with open source">
          {LIBRARIES.map((lib) => (
            <Row key={lib.name} label={lib.name} onPress={() => openLink(lib.url)}>
              <Text style={{ color: colors.sub, fontSize: 13 }}>MIT</Text>
            </Row>
          ))}
        </Section>
        <Text style={{ color: colors.sub, fontSize: 12.5, lineHeight: 18, textAlign: 'center', marginTop: 14, paddingHorizontal: 32 }}>
          Thank you to the maintainers of these projects. Full licence texts are in each project’s repository.
        </Text>
      </ScrollView>
    </View>
  );
}
