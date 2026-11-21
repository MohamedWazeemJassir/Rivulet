// Themed replacement for Alert.alert: same call shape, rendered by <DialogHost /> in the app's own theme.
import { create } from 'zustand';

export const useDialog = create(() => ({ current: null }));

// showAlert(title, message?, [{ text, style: 'cancel' | 'destructive' | 'default', onPress }])
export function showAlert(title, message, buttons) {
  const list = buttons && buttons.length ? buttons : [{ text: 'OK' }];
  useDialog.setState({ current: { title, message: message || '', buttons: list } });
}

export function closeDialog() {
  useDialog.setState({ current: null });
}
