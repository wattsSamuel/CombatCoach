import { Component, ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { logError } from "../utils/errorLog";

type State = { failed: boolean };

export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    void logError(error, "render");
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: "#000" }}>
        <Text style={{ color: "#fff", fontSize: 22, fontWeight: "900", textAlign: "center" }}>Something went wrong</Text>
        <Text style={{ color: "#ccc", marginVertical: 12, textAlign: "center" }}>
          Your data is safe. The error was saved to Diagnostics in Settings.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => this.setState({ failed: false })}
          style={{ backgroundColor: "#d90429", paddingHorizontal: 24, paddingVertical: 14, borderRadius: 14 }}
        >
          <Text style={{ color: "#fff", fontWeight: "bold" }}>Try again</Text>
        </Pressable>
      </View>
    );
  }
}
