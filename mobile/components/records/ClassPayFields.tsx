import { Text, View } from 'react-native';
import { Field, Label } from '../CoachUI';
import { OptionPicker } from '../TimePickers';
import { useAppTheme } from '../../contexts/ThemeContext';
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
          options={[
            { label: 'Unpaid', value: 'Unpaid', tone: 'danger' },
            { label: 'Partially paid', value: 'Partial', tone: 'warning' },
            { label: 'Paid', value: 'Paid', tone: 'success' },
          ]}
          onChange={value => setField('coachPaymentStatus', value)}
        />
      )}
      {fields.coachPaymentStatus === 'Partial' && (
        <Field
          label="Coach payment amount received"
          decimal
          value={fields.coachPaymentAmountPaid ?? ''}
          onChange={value => setField('coachPaymentAmountPaid', value)}
        />
      )}
      {(fields.coachPaymentStatus === 'Paid' || fields.coachPaymentStatus === 'Partial') && (
        <OptionPicker
          label="Coach payment method"
          title="Select coach payment method"
          placeholder="Choose method"
          value={fields.coachPaymentMethod || 'Not recorded'}
          options={[
            { label: 'Not recorded', value: 'Not recorded' },
            { label: 'Cash', value: 'Cash' },
            { label: 'Card', value: 'Card' },
            { label: 'Bank transfer', value: 'Bank transfer' },
            { label: 'Online', value: 'Online' },
            { label: 'Other', value: 'Other' },
          ]}
          onChange={value => {
            setField('coachPaymentMethod', value);
            if (!fields.coachPaidAt) setField('coachPaidAt', new Date().toISOString());
          }}
        />
      )}
    </View>
  );
}

export function ClassPaySummary({ fields, currency }: { fields: Fields; currency: string }) {
  const { colors } = useAppTheme();
  const result = classPay(fields);
  if (result.kind === 'unset') return null;
  if (result.kind === 'invalid') return <Label>Coach pay unavailable: {result.error}</Label>;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
      <Label>
        Coach pay: {formatCurrency(result.amount, getCurrencyCode(currency))}
        {fields.coachPayMethod === 'Hourly' ? ` (${fields.coachPayRate} per hour)` : ''}
        {fields.coachPaymentStatus === 'Paid' && fields.coachPaymentMethod
          ? ` · ${fields.coachPaymentMethod}`
          : ''}
      </Label>
      <Text
        style={{
          color: result.status === 'Paid' ? colors.success : colors.warning,
          backgroundColor: result.status === 'Paid' ? `${colors.success}20` : `${colors.warning}20`,
          paddingHorizontal: 10,
          paddingVertical: 4,
          borderRadius: 12,
          overflow: 'hidden',
          fontSize: 12,
          fontWeight: '800',
        }}
      >
        {result.status}
      </Text>
    </View>
  );
}
