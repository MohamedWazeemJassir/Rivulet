// Popup for exporting saved articles: shows the file that will be written and lets the user save it to a folder or share it.
import React from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import Icon from './Icon';
import { useTheme } from '../theme';

export default function ExportDialog({ info, onClose, onSave, onShare }) {
  const { colors } = useTheme();
  const act = (fn) => () => {
    onClose();
    setTimeout(fn, 60);
  };
  return (
    <Modal visible={!!info} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'center', paddingHorizontal: 36 }}>
        {info ? (
          // The inner Pressable keeps taps inside the card from closing it.
          <Pressable style={{ backgroundColor: colors.sheet, borderRadius: 26, padding: 18 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
              <View style={{ marginRight: 12, marginTop: 1 }}>
                <Icon name="document-text-outline" size={26} color={colors.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700', letterSpacing: -0.3 }}>Export saved articles</Text>
                <Text style={{ color: colors.sub, fontSize: 13.5, lineHeight: 19, marginTop: 4 }}>
                  {`${info.count} article${info.count === 1 ? '' : 's'} ready to export. Choose how you'd like to export it.`}
                </Text>
              </View>
            </View>

            <View
              style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.sheetChip, borderRadius: 18, paddingVertical: 10, paddingHorizontal: 14, marginTop: 14 }}
            >
              <Icon name="document-text-outline" size={20} color={colors.text} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text numberOfLines={1} ellipsizeMode="middle" style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>
                  {info.name}
                </Text>
                <Text style={{ color: colors.sub, fontSize: 12.5, marginTop: 1 }}>
                  {`${info.count} article${info.count === 1 ? '' : 's'}  ·  JSON file`}
                </Text>
              </View>
            </View>

            <Pressable
              onPress={act(onSave)}
              android_ripple={{ color: '#ffffff33' }}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 46, borderRadius: 999, backgroundColor: colors.accent, marginTop: 14 }}
            >
              <Icon name="folder-outline" size={19} color="#fff" />
              <Text style={{ color: '#fff', fontSize: 15, fontWeight: '600', marginLeft: 10 }}>Save to a folder</Text>
            </Pressable>

            <Pressable
              onPress={act(onShare)}
              android_ripple={{ color: colors.chip }}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 46, borderRadius: 999, borderWidth: 1.5, borderColor: colors.outline, marginTop: 10 }}
            >
              <Icon name="share-social-outline" size={18} color={colors.text} />
              <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600', marginLeft: 10 }}>Share</Text>
            </Pressable>

            <Pressable onPress={onClose} style={{ alignItems: 'center', paddingTop: 12, paddingBottom: 4 }}>
              <Text style={{ color: colors.sub, fontSize: 15, fontWeight: '600' }}>Cancel</Text>
            </Pressable>
          </Pressable>
        ) : null}
      </Pressable>
    </Modal>
  );
}
