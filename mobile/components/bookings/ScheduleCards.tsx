import { useMemo, useState, ReactNode } from 'react';
import { Animated, PanResponder, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';

import { Entry } from '../../repositories/records';
import { Button, Card, Label, s } from '../CoachUI';
import { useAppTheme } from '../../contexts/ThemeContext';
import { useReducedMotion } from '../../hooks/use-reduced-motion';

function SwipeableCard({
  children,
  onEdit,
  onDelete,
  onMoveNextDay,
}: {
  children: ReactNode;
  onEdit: () => void;
  onDelete: () => void;
  onMoveNextDay?: () => void;
}) {
  const { colors } = useAppTheme();
  const reducedMotion = useReducedMotion();
  const [x] = useState(() => new Animated.Value(0));
  const [y] = useState(() => new Animated.Value(0));
  const panResponder = useMemo(() => PanResponder.create({
      onMoveShouldSetPanResponder: (_, state) =>
        Math.abs(state.dx) > 8 || (Boolean(onMoveNextDay) && Math.abs(state.dy) > 12),
      onPanResponderMove: (_, state) => {
        if (Math.abs(state.dx) > Math.abs(state.dy)) {
          x.setValue(Math.min(0, Math.max(-148, state.dx)));
        } else if (onMoveNextDay) {
          y.setValue(Math.max(0, Math.min(64, state.dy)));
        }
      },
      onPanResponderRelease: (_, state) => {
        if (onMoveNextDay && state.dy > 52 && Math.abs(state.dy) > Math.abs(state.dx)) {
          onMoveNextDay();
          y.setValue(0);
          x.setValue(0);
          return;
        }
        const target = Math.abs(state.dx) > Math.abs(state.dy) && state.dx < -56 ? -148 : 0;
        if (reducedMotion) {
          x.setValue(target);
          y.setValue(0);
        }
        else {
          Animated.spring(x, {
            toValue: target,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
          Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
        }
      },
    }), [onMoveNextDay, reducedMotion, x, y]);
  const runAction = (action: () => void) => {
    if (reducedMotion) x.setValue(0);
    else Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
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
        {...panResponder.panHandlers}
        style={{ transform: [{ translateX: x }, { translateY: y }] }}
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
  onCancel: () => void;
  onRestore: () => void;
  onShareReceipt: () => void;
  onMoveNextDay: () => void;
  coachName?: string;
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
  onCancel,
  onRestore,
  onMoveNextDay,
  onShareReceipt,
  coachName,
}: PtProps) {
  const { fields } = booking;
  const completed = fields.status === 'Completed';
  const cancelled = fields.status === 'Cancelled';
  const canMark = !completed && !cancelled && (fields.date ?? '') <= today;

  return (
    <SwipeableCard onEdit={onEdit} onDelete={onDelete} onMoveNextDay={onMoveNextDay}>
    <Card>
      <Label>PT SESSION · {fields.time} · {fields.client}</Label>
      {cancelled && <Label>Status: Cancelled</Label>}
      {fields.calendarColor && (
        <View style={styles.clientColourRow}>
          <View style={[styles.clientColour, { backgroundColor: fields.calendarColor }]} />
          <Label>Client colour</Label>
        </View>
      )}
      <Label>{fields.duration} minutes</Label>
      {coachName ? <Label>Coach: {coachName}</Label> : fields.coach ? <Label>Coach: {fields.coach}</Label> : null}
      {fields.rate ? <Label>Rate: £{Number(fields.rate).toFixed(2)}</Label> : null}
      <Label>Payment: {fields.paymentStatus || 'Unpaid'}</Label>
      {(!fields.paymentStatus || fields.paymentStatus === 'Unpaid') && (fields.date ?? '') < today && (
        <Label>Payment follow-up needed</Label>
      )}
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
      {cancelled && <Button title="Restore session" secondary disabled={busy} onPress={onRestore} />}
      {(!fields.paymentStatus || fields.paymentStatus === 'Unpaid') && (
        <Button title="Mark paid" secondary disabled={busy} onPress={onMarkPaid} />
      )}
      {fields.paymentStatus === 'Paid' && Number(fields.rate) >= 0 && (
        <Button title="Share receipt" secondary disabled={busy} onPress={onShareReceipt} />
      )}
      <View style={s.row}>
        <Button title="Edit" secondary disabled={busy} onPress={onEdit} />
        {!completed && !cancelled && (
          <Button title="Move 1 day" secondary disabled={busy} onPress={onMoveNextDay} />
        )}
        {onDuplicate && <Button title="Duplicate" secondary disabled={busy} onPress={onDuplicate} />}
        <Button title="Delete" secondary disabled={busy} onPress={onDelete} />
        {!completed && !cancelled && <Button title="Cancel session" secondary disabled={busy} onPress={onCancel} />}
      </View>
    </Card>
    </SwipeableCard>
  );
}

export function ClassScheduleCard({
  classEntry,
  today,
  busy = false,
  onEdit,
  onDuplicate,
  onDelete,
  onComplete,
  onUndo,
  onCancel,
  onRestore,
  onMoveNextDay,
  coachName,
}: {
  classEntry: Entry;
  today?: string;
  busy?: boolean;
  onEdit?: () => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
  onComplete?: () => void;
  onUndo?: () => void;
  onCancel?: () => void;
  onRestore?: () => void;
  coachName?: string;
  onMoveNextDay?: () => void;
}) {
  const { fields } = classEntry;
  const completed = fields.status === 'Completed';
  const cancelled = fields.status === 'Cancelled';
  const edit = onEdit ?? (() => router.push({ pathname: '/classes', params: { id: classEntry.id } }));
  return (
    <SwipeableCard onEdit={edit} onDelete={onDelete ?? (() => undefined)} onMoveNextDay={onMoveNextDay}>
    <Card>
      <Label>CLASS · {fields.name}</Label>
      <Label>
        {fields.startTime ?? fields.time ?? 'Time not set'}
        {fields.endTime ? `–${fields.endTime}` : ''}
      </Label>
      {coachName ? <Label>Coach: {coachName}</Label> : fields.coach ? <Label>Coach: {fields.coach}</Label> : null}
      {fields.duration ? <Label>{fields.duration} minutes</Label> : null}
      <Label>Status: {fields.status || 'Planned'}</Label>
      <View style={s.row}>
        {!completed && !cancelled && onComplete && (fields.date ?? '') <= (today ?? '') && (
          <Button title="Complete class" disabled={busy} onPress={onComplete} />
        )}
        {completed && onUndo && <Button title="Undo complete" secondary disabled={busy} onPress={onUndo} />}
        {cancelled && onRestore && <Button title="Restore class" secondary disabled={busy} onPress={onRestore} />}
        {!completed && !cancelled && onCancel && <Button title="Cancel class" secondary disabled={busy} onPress={onCancel} />}
        <Button title="Edit class" secondary disabled={busy} onPress={edit} />
        {!completed && !cancelled && onMoveNextDay && (
          <Button title="Move class 1 day" secondary disabled={busy} onPress={onMoveNextDay} />
        )}
        {onDuplicate && <Button title="Duplicate class" secondary disabled={busy} onPress={onDuplicate} />}
        {onDelete && <Button title="Delete class" secondary disabled={busy} onPress={onDelete} />}
      </View>
    </Card>
    </SwipeableCard>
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
  clientColourRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  clientColour: { width: 14, height: 14, borderRadius: 7 },
});
