import { useState, ReactNode } from 'react';
import { Animated, PanResponder, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';

import { Entry } from '../../repositories/records';
import { Button, Card, Label, s } from '../CoachUI';
import { useAppTheme } from '../../contexts/ThemeContext';

function SwipeableCard({
  children,
  onEdit,
  onDelete,
}: {
  children: ReactNode;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { colors } = useAppTheme();
  const [gesture] = useState(() => {
    const x = new Animated.Value(0);
    const panResponder = PanResponder.create({
      onMoveShouldSetPanResponder: (_, state) =>
        Math.abs(state.dx) > 8 && Math.abs(state.dx) > Math.abs(state.dy),
      onPanResponderMove: (_, state) => x.setValue(Math.min(0, Math.max(-148, state.dx))),
      onPanResponderRelease: (_, state) => {
        Animated.spring(x, {
          toValue: state.dx < -56 ? -148 : 0,
          useNativeDriver: true,
          bounciness: 0,
        }).start();
      },
    });
    return { x, panResponder };
  });
  const runAction = (action: () => void) => {
    Animated.spring(gesture.x, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
    action();
  };

  return (
    <View style={styles.swipeShell}>
      <View style={styles.swipeActions}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Edit session from swipe actions"
          onPress={() => runAction(onEdit)}
          style={[styles.swipeAction, { backgroundColor: colors.secondaryButton }]}
        >
          <Text style={[styles.swipeText, { color: colors.text }]}>Change</Text>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Delete session from swipe actions"
          onPress={() => runAction(onDelete)}
          style={[styles.swipeAction, { backgroundColor: colors.accentText }]}
        >
          <Text style={[styles.swipeText, { color: '#FFFFFF' }]}>Remove</Text>
        </TouchableOpacity>
      </View>
      <Animated.View
        {...gesture.panResponder.panHandlers}
        style={{ transform: [{ translateX: gesture.x }] }}
      >
        {children}
      </Animated.View>
    </View>
  );
}

type PtProps = {
  booking: Entry;
  today: string;
  busy: boolean;
  onEdit: () => void;
  onDuplicate?: () => void;
  onDelete: () => void;
  onAttendance: (attendance: 'Attended' | 'No-show') => void;
  onUndo: () => void;
  onMarkPaid: () => void;
  onMessage?: () => void;
};

export function PtSessionCard({
  booking,
  today,
  busy,
  onEdit,
  onDuplicate,
  onDelete,
  onAttendance,
  onUndo,
  onMarkPaid,
  onMessage,
}: PtProps) {
  const { fields } = booking;
  const completed = fields.status === 'Completed';
  const canMark = !completed && (fields.date ?? '') <= today;

  return (
    <SwipeableCard onEdit={onEdit} onDelete={onDelete}>
    <Card>
      <Label>PT SESSION · {fields.time} · {fields.client}</Label>
      <Label>{fields.duration} minutes</Label>
      {fields.coach ? <Label>Coach: {fields.coach}</Label> : null}
      {fields.rate ? <Label>Rate: £{Number(fields.rate).toFixed(2)}</Label> : null}
      <Label>Payment: {fields.paymentStatus || 'Unpaid'}</Label>
      {completed ? <Label>Attendance: {fields.attendance ?? 'Attended'}</Label> : null}
      {fields.seriesId && (
        <Label>Weekly session {fields.seriesIndex} of {fields.seriesCount}</Label>
      )}
      {fields.notes ? <Label>{fields.notes}</Label> : null}
      {canMark && (
        <View style={s.row}>
          <Button title="Attended" disabled={busy} onPress={() => onAttendance('Attended')} />
          <Button title="No-show" secondary disabled={busy} onPress={() => onAttendance('No-show')} />
        </View>
      )}
      {completed && <Button title="Undo attendance" secondary disabled={busy} onPress={onUndo} />}
      {(!fields.paymentStatus || fields.paymentStatus === 'Unpaid') && (
        <Button title="Mark paid" secondary disabled={busy} onPress={onMarkPaid} />
      )}
      {!completed && onMessage && <Button title="Message client" secondary disabled={busy} onPress={onMessage} />}
      <View style={s.row}>
        <Button title="Edit" secondary disabled={busy} onPress={onEdit} />
        {onDuplicate && <Button title="Duplicate" secondary disabled={busy} onPress={onDuplicate} />}
        <Button title="Delete" secondary disabled={busy} onPress={onDelete} />
      </View>
    </Card>
    </SwipeableCard>
  );
}

export function ClassScheduleCard({ classEntry }: { classEntry: Entry }) {
  const { fields } = classEntry;
  return (
    <Card>
      <Label>CLASS · {fields.name}</Label>
      <Label>
        {fields.startTime ?? fields.time ?? 'Time not set'}
        {fields.endTime ? `–${fields.endTime}` : ''}
      </Label>
      {fields.coach ? <Label>Coach: {fields.coach}</Label> : null}
      {fields.duration ? <Label>{fields.duration} minutes</Label> : null}
      <Label>Status: {fields.status || 'Planned'}</Label>
      <Button
        title="Edit class"
        secondary
        onPress={() => router.push({ pathname: '/classes', params: { id: classEntry.id } })}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  swipeShell: { overflow: 'hidden', borderRadius: 12 },
  swipeActions: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 148,
    flexDirection: 'row',
  },
  swipeAction: {
    width: 74,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swipeText: { fontSize: 14, fontWeight: '800' },
});
