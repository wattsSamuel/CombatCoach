import { Text, View } from "react-native";

import { useAppTheme } from "../contexts/ThemeContext";
import { Button, Label, s } from "./CoachUI";

export const paymentMethods = [
  "Not recorded",
  "Cash",
  "Card",
  "Bank transfer",
  "Online",
  "Other",
] as const;

export function PaymentMethodPicker({
  value,
  onChange,
  label = "Payment method",
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={{ gap: 8 }}>
      <Label>{label}</Label>
      <View style={s.row}>
        {paymentMethods.map(method => (
          <Button
            key={method}
            title={method}
            compact
            secondary={value !== method}
            accessibilityState={{ selected: value === method }}
            onPress={() => onChange(method)}
          />
        ))}
      </View>
      <Text style={{ color: colors.secondaryText, fontSize: 12 }}>
        Selected: {value}
      </Text>
    </View>
  );
}
