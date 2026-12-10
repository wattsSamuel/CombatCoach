import { View } from 'react-native';
import { Field, Label } from '../CoachUI';
import { OptionPicker } from '../TimePickers';
import { Fields } from '../../repositories/records';
import { classPay } from '../../utils/classPay';
import { formatCurrency, getCurrencyCode } from '../../utils/currency';

export default function ClassPayFields({
  fields,
  currency,
  setField,
}: {
  fields: Fields;
  currency: string;
  setField: (key: string, value: string) => void;
}) {
  const method = fields.coachPayMethod || 'Fixed';
  const result = classPay(fields);
  return (
    <View style={{ gap: 8 }}>
      <Label>Coach pay</Label>
      <OptionPicker
        label="Coach pay method"
        title="Select coach pay method"
        placeholder="Choose pay method"
        value={method}
        options={[
          { label: 'Fixed per class', value: 'Fixed' },
          { label: 'Hourly rate', value: 'Hourly' },
        ]}
        onChange={value => setField('coachPayMethod', value)}
      />
      <Field
        label={`${method === 'Hourly' ? 'Coach hourly rate' : 'Coach pay per class'} (${getCurrencyCode(currency)})`}
        decimal
        value={fields.coachPayRate ?? ''}
        onChange={value => {
          setField('coachPayRate', value);
          if (!value.trim()) setField('coachPaymentStatus', 'Unpaid');
        }}
      />
      {result.kind === 'valid' && (
        <Label>Coach pay for this class: {formatCurrency(result.amount, getCurrencyCode(currency))}</Label>
      )}
      {fields.coachPayRate?.trim() && (
        <OptionPicker
          label="Coach payment status"
          title="Select coach payment status"
          placeholder="Choose payment status"
          value={fields.coachPaymentStatus || 'Unpaid'}
          options={[{ label: 'Unpaid', value: 'Unpaid' }, { label: 'Paid', value: 'Paid' }]}
          onChange={value => setField('coachPaymentStatus', value)}
        />
      )}
    </View>
  );
}

export function ClassPaySummary({ fields, currency }: { fields: Fields; currency: string }) {
  const result = classPay(fields);
  if (result.kind === 'unset') return null;
  if (result.kind === 'invalid') return <Label>Coach pay unavailable: {result.error}</Label>;
  return (
    <Label>
      Coach pay: {formatCurrency(result.amount, getCurrencyCode(currency))} · {result.status}
      {fields.coachPayMethod === 'Hourly' ? ` (${fields.coachPayRate} per hour)` : ''}
    </Label>
  );
}
