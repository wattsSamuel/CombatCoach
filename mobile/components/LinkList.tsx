import { Linking, Text, TouchableOpacity, View } from "react-native";

import { useAppTheme } from "../contexts/ThemeContext";
import { parseLinks } from "../utils/coaching";

export default function LinkList({ value }: { value: string | undefined }) {
  const { colors } = useAppTheme();
  const links = parseLinks(value);
  if (links.length === 0) return null;

  return (
    <View style={{ gap: 4 }}>
      {links.map((url) => (
        <TouchableOpacity
          key={url}
          accessibilityRole="link"
          accessibilityLabel={`Open ${url}`}
          onPress={() => void Linking.openURL(url).catch(() => undefined)}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Text numberOfLines={1} style={{ color: colors.accentText, textDecorationLine: "underline" }}>
            {url}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}
