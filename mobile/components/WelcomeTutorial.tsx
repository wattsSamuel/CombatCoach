import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '../contexts/ThemeContext';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { completeWelcomeTutorial, welcomeTutorialCompleted } from '../utils/onboarding';
import { logError } from '../utils/errorLog';
import { Button, Field } from './CoachUI';
import { saveUserAiApiKey } from '../services/aiCredentials';

const steps: {
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    title: 'Welcome to Combat Coach',
    description: 'Keep your coaching day, training plans, clients, and progress together in one place.',
    icon: 'fitness-outline',
  },
  {
    title: 'Run your day',
    description: 'Schedule PT sessions and classes, set date-specific PT availability, sync events with your device calendar, and publish public booking times.',
    icon: 'calendar-outline',
  },
  {
    title: 'Train and track',
    description: 'Start the keep-awake timer, use the Android timer widget, plan sessions, record attendance, and review student goals and progress.',
    icon: 'stopwatch-outline',
  },
  {
    title: 'Stay connected',
    description: 'Use WhatsApp, SMS, email or the share sheet for booking confirmations, schedule changes and class announcements. Communication history stays with student profiles.',
    icon: 'chatbubbles-outline',
  },
  {
    title: 'Cloud sync and safety',
    description: 'Cloud sync keeps approved records between devices. Automatic backups are encrypted, diagnostics redact common personal details, and app lock protects local coaching data.',
    icon: 'cloud-done-outline',
  },
  {
    title: 'Optional AI coaching',
    description: 'Add your own OpenAI API key to draft class plans and progress summaries. Your key stays in the device secure keystore, and every suggestion requires coach review.',
    icon: 'sparkles-outline',
  },
];

export default function WelcomeTutorial() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [aiApiKey, setAiApiKey] = useState('');

  useEffect(() => {
    let active = true;
    void welcomeTutorialCompleted()
      .then(completed => {
        if (active) setVisible(!completed);
      })
      .catch(cause => {
        logError(cause, 'welcome-tutorial');
      });
    return () => {
      active = false;
    };
  }, []);

  const finish = async () => {
    setSaving(true);
    setError('');
    try {
      if (aiApiKey.trim()) await saveUserAiApiKey(aiApiKey);
      await completeWelcomeTutorial(Boolean(aiApiKey.trim()));
      setVisible(false);
    } catch (cause) {
      setError('The tutorial could not be saved. Try again.');
      logError(cause, 'welcome-tutorial');
    } finally {
      setSaving(false);
    }
  };

  const current = steps[step];

  return (
    <Modal
      animationType={reducedMotion ? 'none' : 'fade'}
      onRequestClose={() => void finish()}
      transparent
      visible={visible}
    >
      <View style={styles.backdrop}>
        <View
          accessibilityViewIsModal
          style={[
            styles.card,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              marginTop: insets.top + 20,
              marginBottom: insets.bottom + 20,
            },
          ]}
        >
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Skip welcome tutorial"
            disabled={saving}
            onPress={() => void finish()}
            style={styles.skip}
          >
            <Text style={{ color: colors.secondaryText, fontWeight: '700' }}>Skip</Text>
          </TouchableOpacity>

          <View style={[styles.icon, { backgroundColor: colors.secondaryButton }]}>
            <Ionicons name={current.icon} size={52} color={colors.primary} />
          </View>

          <View style={styles.copy}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
              {current.title}
            </Text>
            <Text style={[styles.description, { color: colors.secondaryText }]}>
              {current.description}
            </Text>
          </View>

          {current.title === 'Optional AI coaching' && (
            <Field
              label="Your OpenAI API key (optional)"
              value={aiApiKey}
              secureTextEntry
              helper="Stored securely on this device. You can add, replace, or remove it later in Settings."
              onChange={setAiApiKey}
            />
          )}

          <View
            accessibilityLabel={`Welcome tutorial step ${step + 1} of ${steps.length}`}
            style={styles.dots}
          >
            {steps.map((item, index) => (
              <View
                key={item.title}
                style={[
                  styles.dot,
                  {
                    backgroundColor: index === step ? colors.primary : colors.border,
                    width: index === step ? 22 : 8,
                  },
                ]}
              />
            ))}
          </View>

          {error !== '' && (
            <Text accessibilityRole="alert" style={[styles.error, { color: colors.accentText }]}>
              {error}
            </Text>
          )}

          <View style={styles.actions}>
            {step > 0 && (
              <Button
                compact
                disabled={saving}
                secondary
                title="Back"
                onPress={() => setStep(value => value - 1)}
              />
            )}
            <View style={{ flex: 1 }}>
              <Button
                compact
                disabled={saving}
                title={saving ? 'Saving…' : step === steps.length - 1 ? 'Get started' : 'Next'}
                onPress={() => {
                  if (step === steps.length - 1) void finish();
                  else setStep(value => value + 1);
                }}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: 24,
    padding: 24,
    gap: 24,
  },
  skip: {
    alignSelf: 'flex-end',
    minHeight: 44,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  icon: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  copy: {
    alignItems: 'center',
    gap: 12,
  },
  title: {
    fontSize: 27,
    lineHeight: 33,
    fontWeight: '900',
    textAlign: 'center',
  },
  description: {
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  dot: {
    height: 8,
    borderRadius: 4,
  },
  error: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
});
