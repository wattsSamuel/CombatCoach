import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { useAppTheme } from './ThemeContext';
import { useReducedMotion } from '../hooks/use-reduced-motion';

type FeedbackOptions = {
  message: string;
  tone?: 'success' | 'error' | 'neutral';
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
  duration?: number;
};

type Feedback = FeedbackOptions & { id: number };

const FeedbackContext = createContext<(options: FeedbackOptions) => void>(() => undefined);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const { colors } = useAppTheme();
  const reducedMotion = useReducedMotion();
  const [feedback, setFeedback] = useState<Feedback>();
  const opacity = useRef(new Animated.Value(0)).current;
  const id = useRef(0);

  const dismiss = useCallback(() => {
    Animated.timing(opacity, {
      toValue: 0,
      duration: reducedMotion ? 0 : 150,
      useNativeDriver: true,
    }).start(() => setFeedback(undefined));
  }, [opacity, reducedMotion]);

  const showFeedback = useCallback((options: FeedbackOptions) => {
    id.current += 1;
    opacity.stopAnimation();
    setFeedback({ ...options, id: id.current });
    opacity.setValue(reducedMotion ? 1 : 0);
    Animated.timing(opacity, {
      toValue: 1,
      duration: reducedMotion ? 0 : 180,
      useNativeDriver: true,
    }).start();
  }, [opacity, reducedMotion]);

  useEffect(() => {
    if (!feedback) return;
    const timeout = setTimeout(dismiss, feedback.duration ?? (feedback.actionLabel ? 7000 : 3500));
    return () => clearTimeout(timeout);
  }, [dismiss, feedback]);

  const tone = feedback?.tone ?? 'neutral';
  const backgroundColor =
    tone === 'success' ? colors.success :
      tone === 'error' ? colors.accentText :
        colors.card;
  const foregroundColor = tone === 'neutral' ? colors.text : '#FFFFFF';

  return (
    <FeedbackContext.Provider value={showFeedback}>
      {children}
      {feedback && (
        <Animated.View
          accessibilityLiveRegion="polite"
          accessibilityRole={tone === 'error' ? 'alert' : undefined}
          style={[styles.toast, { backgroundColor, borderColor: colors.border, opacity }]}
        >
          <Text style={[styles.message, { color: foregroundColor }]}>{feedback.message}</Text>
          {feedback.actionLabel && feedback.onAction && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={feedback.actionLabel}
              onPress={() => {
                const result = feedback.onAction?.();
                dismiss();
                void Promise.resolve(result).catch(cause =>
                  showFeedback({ message: String(cause), tone: 'error' })
                );
              }}
              style={styles.action}
            >
              <Text style={[styles.actionText, { color: foregroundColor }]}>{feedback.actionLabel}</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Dismiss message"
            onPress={dismiss}
            style={styles.close}
          >
            <Text style={{ color: foregroundColor, fontSize: 19 }}>×</Text>
          </TouchableOpacity>
        </Animated.View>
      )}
    </FeedbackContext.Provider>
  );
}

export function useFeedback() {
  return useContext(FeedbackContext);
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 90,
    minHeight: 52,
    borderWidth: 1,
    borderRadius: 12,
    paddingLeft: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    elevation: 10,
    zIndex: 2000,
  },
  message: { flex: 1, fontSize: 14, fontWeight: '700' },
  action: { minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' },
  actionText: { fontWeight: '900', textDecorationLine: 'underline' },
  close: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
