import { Linking, Platform, Share } from 'react-native';

export type PaymentChannel = 'share' | 'sms' | 'email';

// Open the device's native composer when a specific delivery channel is selected.
export async function sendPaymentMessage(
  channel: PaymentChannel,
  title: string,
  message: string
) {
  if (channel === 'sms') {
    const separator = Platform.OS === 'ios' ? '&' : '?';
    const url = `sms:${separator}body=${encodeURIComponent(message)}`;
    if (await Linking.canOpenURL(url)) return Linking.openURL(url);
    throw new Error('SMS is unavailable on this device.');
  }
  if (channel === 'email') {
    const url = `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(message)}`;
    if (await Linking.canOpenURL(url)) return Linking.openURL(url);
    throw new Error('Email is unavailable on this device.');
  }
  await Share.share({ title, message });
}

