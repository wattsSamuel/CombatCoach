import { Button, Label } from '../CoachUI';
import { OptionPicker } from '../TimePickers';
import { useTimerAudio } from '../../hooks/use-timer-audio';
import { Fields } from '../../repositories/records';
import { readTimerSoundSettings, TimerSoundSection, timerSoundOptions, timerSoundSections } from '../../utils/timerSounds';

export default function TimerSoundSettings({
  values,
  set,
  onError,
}: {
  values: Fields;
  set: (key: string, value: string) => void;
  onError: (message: string) => void;
}) {
  const playSound = useTimerAudio();

  const preview = async (section: TimerSoundSection) => {
    try {
      const settings = readTimerSoundSettings(values);
      await playSound(settings[section], settings.volume);
    } catch (cause) {
      onError(`Could not preview timer sound: ${String(cause)}`);
    }
  };

  return (
    <>
      <Label>Timer sounds</Label>
      <Label>Choose a sound for each stage. The phone&apos;s media volume controls the maximum volume.</Label>
      <OptionPicker
        label="Timer sound volume"
        title="Select timer sound volume"
        placeholder="Select volume"
        value={values.timerVolume ?? '1'}
        options={[
          { label: '25%', value: '0.25' },
          { label: '50%', value: '0.5' },
          { label: '75%', value: '0.75' },
          { label: '100%', value: '1' },
        ]}
        onChange={value => set('timerVolume', value)}
      />
      {timerSoundSections.map(section => (
        <OptionPickerWithPreview
          key={section.key}
          label={section.label}
          value={values[section.key] ?? section.defaultSound}
          onChange={value => set(section.key, value)}
          onPreview={() => void preview(section.key)}
        />
      ))}
    </>
  );
}

function OptionPickerWithPreview({
  label,
  value,
  onChange,
  onPreview,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onPreview: () => void;
}) {
  return (
    <>
      <OptionPicker
        label={label}
        title={`Select sound: ${label}`}
        placeholder="Select sound"
        value={value}
        options={[...timerSoundOptions]}
        onChange={onChange}
      />
      <Button title={`Preview ${label}`} secondary disabled={value === 'none'} onPress={onPreview} />
    </>
  );
}
