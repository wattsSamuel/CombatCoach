import { useState } from "react";
import { Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { calendarColors } from "../constants/calendarColors";
import { useAppTheme } from "../contexts/ThemeContext";
import { Button, Label } from "./CoachUI";

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
};

const quickColors = calendarColors.slice(0, 8);
const wheelColors = [
  { name: "Red", hue: 0 },
  { name: "Orange red", hue: 20 },
  { name: "Orange", hue: 35 },
  { name: "Yellow", hue: 55 },
  { name: "Yellow green", hue: 85 },
  { name: "Green", hue: 120 },
  { name: "Mint", hue: 150 },
  { name: "Turquoise", hue: 175 },
  { name: "Cyan", hue: 195 },
  { name: "Blue", hue: 220 },
  { name: "Purple", hue: 265 },
  { name: "Pink", hue: 325 },
];
const shadeLightness = [32, 42, 50, 58, 66, 74, 82];

function hslToHex(hue: number, saturation: number, lightness: number) {
  const s = saturation / 100;
  const l = lightness / 100;
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const segment = hue / 60;
  const x = chroma * (1 - Math.abs((segment % 2) - 1));
  const offset = l - chroma / 2;
  const [red, green, blue] =
    segment < 1 ? [chroma, x, 0] :
    segment < 2 ? [x, chroma, 0] :
    segment < 3 ? [0, chroma, x] :
    segment < 4 ? [0, x, chroma] :
    segment < 5 ? [x, 0, chroma] :
    [chroma, 0, x];

  return `#${[red, green, blue]
    .map(channel => Math.round((channel + offset) * 255).toString(16).padStart(2, "0"))
    .join("")}`.toUpperCase();
}

export default function CalendarColorPicker({ label, value, onChange }: Props) {
  const { colors } = useAppTheme();
  const [visible, setVisible] = useState(false);
  const [selectedHue, setSelectedHue] = useState(220);
  const [selectedColor, setSelectedColor] = useState(value || hslToHex(220, 78, 50));

  const choose = (color: string) => {
    onChange(color.toUpperCase());
    setVisible(false);
  };

  const swatch = (color: string, expanded = false) => (
    <TouchableOpacity
      key={color}
      accessibilityRole="button"
      accessibilityLabel={`Set calendar colour ${color}`}
      accessibilityState={{ selected: value.toUpperCase() === color }}
      onPress={() => expanded ? choose(color) : onChange(color)}
      style={[
        styles.swatch,
        { backgroundColor: color, borderColor: colors.border },
        value.toUpperCase() === color && { borderColor: colors.text, borderWidth: 4 },
      ]}
    />
  );

  return (
    <View style={styles.container}>
      <Label>{label}</Label>
      <View style={styles.quickSwatches}>
        {quickColors.map(color => swatch(color))}
      </View>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`More calendar colours: ${value || "No colour selected"}`}
        accessibilityState={{ expanded: visible }}
        onPress={() => {
          setSelectedColor(value || hslToHex(selectedHue, 78, 50));
          setVisible(true);
        }}
        style={[styles.moreButton, { backgroundColor: colors.secondaryButton, borderColor: colors.border }]}
      >
        <View style={[styles.preview, { backgroundColor: value || colors.primary }]} />
        <Text style={[styles.moreText, { color: colors.text }]}>More colours</Text>
      </TouchableOpacity>

      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => setVisible(false)}
      >
        <View style={styles.backdrop}>
          <View style={[styles.modal, { backgroundColor: colors.card }]}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
              Choose calendar colour
            </Text>
            <View style={styles.wheel}>
              {wheelColors.map(({ name, hue }, index) => {
                const angle = (index / wheelColors.length) * Math.PI * 2 - Math.PI / 2;
                const wheelColor = hslToHex(hue, 78, 50);
                return (
                  <TouchableOpacity
                    key={name}
                    accessibilityRole="button"
                    accessibilityLabel={`Choose ${name.toLowerCase()}`}
                    accessibilityState={{ selected: selectedHue === hue }}
                    onPress={() => {
                      setSelectedHue(hue);
                      setSelectedColor(wheelColor);
                    }}
                    style={[
                      styles.wheelSwatch,
                      {
                        backgroundColor: wheelColor,
                        left: 110 + Math.cos(angle) * 84,
                        top: 110 + Math.sin(angle) * 84,
                        borderColor: selectedHue === hue ? colors.text : colors.border,
                        borderWidth: selectedHue === hue ? 4 : 2,
                      },
                    ]}
                  />
                );
              })}
              <View
                accessibilityLabel="Selected colour preview"
                style={[styles.wheelPreview, { backgroundColor: selectedColor, borderColor: colors.border }]}
              />
            </View>
            <Text style={[styles.shadeLabel, { color: colors.secondaryText }]}>
              Choose a darker or lighter shade
            </Text>
            <View style={styles.shades}>
              {shadeLightness.map(lightness => {
                const shade = hslToHex(selectedHue, 78, lightness);
                return (
                  <TouchableOpacity
                    key={lightness}
                    accessibilityRole="button"
                    accessibilityLabel={lightness < 50 ? "Darker shade" : lightness > 60 ? "Lighter shade" : "Medium shade"}
                    accessibilityState={{ selected: selectedColor === shade }}
                    onPress={() => setSelectedColor(shade)}
                    style={[
                      styles.shade,
                      {
                        backgroundColor: shade,
                        borderColor: selectedColor === shade ? colors.text : colors.border,
                      },
                    ]}
                  />
                );
              })}
            </View>
            <Button title="Use this colour" onPress={() => choose(selectedColor)} />
            <Button title="Cancel" secondary onPress={() => setVisible(false)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  quickSwatches: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  swatch: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
  },
  moreButton: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  preview: { width: 22, height: 22, borderRadius: 11 },
  moreText: { fontWeight: "700" },
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0, 0, 0, 0.65)",
  },
  modal: {
    maxHeight: "92%",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 32,
    gap: 12,
  },
  title: { fontSize: 20, fontWeight: "bold" },
  wheel: {
    width: 220,
    height: 220,
    alignSelf: "center",
    position: "relative",
  },
  wheelSwatch: {
    width: 36,
    height: 36,
    borderRadius: 18,
    position: "absolute",
    marginLeft: -18,
    marginTop: -18,
  },
  wheelPreview: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 2,
    position: "absolute",
    left: 74,
    top: 74,
  },
  shadeLabel: { fontSize: 13, fontWeight: "700", textAlign: "center" },
  shades: { flexDirection: "row", justifyContent: "center", gap: 8 },
  shade: {
    width: 36,
    height: 44,
    borderRadius: 9,
    borderWidth: 3,
  },
});
