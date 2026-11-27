import { useState } from "react";

import {
  ScrollView,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from "react-native";

import { techniques } from "../constants/techniques";

export default function ComboBuilder() {
  const [combo, setCombo] = useState<string[]>([]);

  const addTechnique = (technique: string) => {
    setCombo((previous) => [...previous, technique]);
  };

  const undo = () => {
    setCombo((previous) => previous.slice(0, -1));
  };

  const clear = () => {
    setCombo([]);
  };

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.heading}>
        BUILD COMBINATION
      </Text>

      <View style={styles.preview}>
        <Text style={styles.comboText}>
          {combo.length
            ? combo.join(" → ")
            : "Select your techniques"}
        </Text>
      </View>

      <View style={styles.controls}>
        <TouchableOpacity
          style={styles.button}
          onPress={undo}
        >
          <Text style={styles.buttonText}>UNDO</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.button}
          onPress={clear}
        >
          <Text style={styles.buttonText}>CLEAR</Text>
        </TouchableOpacity>
      </View>

      {Object.entries(techniques).map(
        ([category, items]) => (
          <View key={category}>
            <Text style={styles.category}>
              {category.toUpperCase()}
            </Text>

            <View style={styles.grid}>
              {items.map((technique) => (
                <TouchableOpacity
                  key={technique}
                  style={styles.technique}
                  onPress={() => addTechnique(technique)}
                >
                  <Text style={styles.buttonText}>
                    {technique}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0D0D0D",
    padding: 20,
  },
  heading: {
    color: "white",
    fontSize: 25,
    fontWeight: "bold",
    marginBottom: 20,
  },
  preview: {
    backgroundColor: "#1A1A1A",
    padding: 20,
    borderRadius: 12,
    minHeight: 100,
  },
  comboText: {
    color: "white",
    fontSize: 18,
    lineHeight: 28,
  },
  controls: {
    flexDirection: "row",
    gap: 10,
    marginTop: 15,
  },
  button: {
    backgroundColor: "#DC2626",
    padding: 15,
    borderRadius: 8,
  },
  buttonText: {
    color: "white",
    fontWeight: "bold",
  },
  category: {
    color: "#F59E0B",
    fontSize: 18,
    marginTop: 24,
    marginBottom: 12,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  technique: {
    backgroundColor: "#262626",
    padding: 15,
    borderRadius: 8,
  },
});