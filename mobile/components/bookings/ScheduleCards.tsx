import { View } from 'react-native';
import { router } from 'expo-router';

import { Entry } from '../../repositories/records';
import { Button, Card, Label, s } from '../CoachUI';

type PtProps = {
  booking: Entry;
  today: string;
  busy: boolean;
  onEdit: () => void;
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
        <Button title="Delete" secondary disabled={busy} onPress={onDelete} />
      </View>
    </Card>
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
