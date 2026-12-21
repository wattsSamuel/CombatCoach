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
}: {
  children: ReactNode;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { colors } = useAppTheme();
  const reducedMotion = useReducedMotion();
  const [x] = useState(() => new Animated.Value(0));
  const panResponder = useMemo(() => PanResponder.create({
      onMoveShouldSetPanResponder: (_, state) =>
        Math.abs(state.dx) > 8 && Math.abs(state.dx) > Math.abs(state.dy),
      onPanResponderMove: (_, state) => {
        x.setValue(Math.min(0, Math.max(-148, state.dx)));
      },
      onPanResponderRelease: (_, state) => {
        const target = Math.abs(state.dx) > Math.abs(state.dy) && state.dx < -56 ? -148 : 0;
        if (reducedMotion) {
          x.setValue(target);
        }
        else {
          Animated.spring(x, {
            toValue: target,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        }
      },
    }), [reducedMotion, x]);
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
        style={{ transform: [{ translateX: x }] }}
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
  onAddToCalendar?: () => void;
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
  onAddToCalendar,
  onShareReceipt,
  coachName,
}: PtProps) {
  const { colors } = useAppTheme();
  const { fields } = booking;
  const completed = fields.status === 'Completed';
  const cancelled = fields.status === 'Cancelled';
  const canMark = !completed && !cancelled && (fields.date ?? '') <= today;

  return (
    <SwipeableCard onEdit={onEdit} onDelete={onDelete}>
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
      <Text
        style={[
          styles.statusPill,
          styles.inlineStatus,
          {
            color: fields.paymentStatus === 'Paid' ? colors.success : colors.warning,
            backgroundColor: fields.paymentStatus === 'Paid'
              ? `${colors.success}20`
              : `${colors.warning}20`,
          },
        ]}
      >
        {`Payment: ${fields.paymentStatus || 'Unpaid'}`}
      </Text>
      {(!fields.paymentStatus || fields.paymentStatus === 'Unpaid') && (fields.date ?? '') < today && (
        <Label>Payment follow-up needed</Label>
      )}
      {completed ? <Label>Attendance: {fields.attendance ?? 'Attended'}</Label> : null}
      {fields.seriesId && (
        <Label>Weekly session {fields.seriesIndex} of {fields.seriesCount}</Label>
      )}
      {fields.sessionGoal ? <Label>Focus: {fields.sessionGoal}</Label> : null}
      {fields.warmup ? <Label>Warm-up: {fields.warmup}</Label> : null}
      {fields.drills ? <Label>Drills: {fields.drills}</Label> : null}
      {fields.sparring ? <Label>Finish: {fields.sparring}</Label> : null}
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
        {!completed && !cancelled && onAddToCalendar && (
          <Button title="Add to calendar" secondary disabled={busy} onPress={onAddToCalendar} />
        )}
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
  onAddToCalendar,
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
  onAddToCalendar?: () => void;
}) {
  const { colors } = useAppTheme();
  const { fields } = classEntry;
  const completed = fields.status === 'Completed';
  const cancelled = fields.status === 'Cancelled';
  let rosterCount = 0;
  try {
    const roster: unknown = JSON.parse(fields.rosterStudentIds || '[]');
    rosterCount = Array.isArray(roster) ? roster.length : 0;
  } catch {
    rosterCount = 0;
  }
  const edit = onEdit ?? (() => router.push({ pathname: '/classes', params: { id: classEntry.id } }));
  return (
    <SwipeableCard onEdit={edit} onDelete={onDelete ?? (() => undefined)}>
    <Card>
      <Label>CLASS · {fields.name}</Label>
      <Label>
        {fields.startTime ?? fields.time ?? 'Time not set'}
        {fields.endTime ? `–${fields.endTime}` : ''}
      </Label>
      {coachName ? <Label>Coach: {coachName}</Label> : fields.coach ? <Label>Coach: {fields.coach}</Label> : null}
      {fields.duration ? <Label>{fields.duration} minutes</Label> : null}
      {completed && (
        <Label>
          Completed · {rosterCount} {rosterCount === 1 ? "student" : "students"} on roster
          {fields.coachPaymentStatus ? ` · ${fields.coachPaymentStatus} pay` : ""}
        </Label>
      )}
      <Text
        style={[
          styles.statusPill,
          styles.inlineStatus,
          {
            color: fields.status === 'Completed'
              ? colors.success
              : fields.status === 'Cancelled'
                ? colors.accentText
                : colors.warning,
            backgroundColor: fields.status === 'Completed'
              ? `${colors.success}20`
              : fields.status === 'Cancelled'
                ? `${colors.accentText}20`
                : `${colors.warning}20`,
          },
        ]}
      >
        Status: {fields.status || 'Planned'}
      </Text>
      {fields.coachPayRate && (
        <View style={styles.statusRow}>
          <Label>Coach payment</Label>
          <Text
            style={[
              styles.statusPill,
              {
                color: fields.coachPaymentStatus === 'Paid' ? colors.success : colors.warning,
                backgroundColor: fields.coachPaymentStatus === 'Paid'
                  ? `${colors.success}20`
                  : `${colors.warning}20`,
              },
            ]}
          >
            {fields.coachPaymentStatus || 'Unpaid'}
          </Text>
        </View>
      )}
      <View style={s.row}>
        {!completed && !cancelled && onAddToCalendar && (
          <Button title="Add to calendar" secondary disabled={busy} onPress={onAddToCalendar} />
        )}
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
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    overflow: 'hidden',
    fontSize: 12,
    fontWeight: '800',
  },
  inlineStatus: { alignSelf: 'flex-start' },
  clientColourRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  clientColour: { width: 14, height: 14, borderRadius: 7 },
});
