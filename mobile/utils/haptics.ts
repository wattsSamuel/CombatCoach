import * as Haptics from 'expo-haptics';

const play = (feedback: () => Promise<void>) => {
  void feedback().catch(() => undefined);
};

export function hapticSelection() {
  play(() => Haptics.selectionAsync());
}

export function hapticLight() {
  play(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
}

export function hapticHeavy() {
  play(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy));
}

export function hapticSuccess() {
  play(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
}

export function hapticWarning() {
  play(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
}

export function hapticError() {
  play(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
}
