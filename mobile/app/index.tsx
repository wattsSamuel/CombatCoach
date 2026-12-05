import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from "react-native";

import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

const features = [
  {
    title: "Combo Builder",
    description: "Create and save combinations",
    icon: "🥊",
    route: "/combos",
  },
  {
    title: "Round Timer",
    description: "Rounds, rest and intervals",
    icon: "⏱",
    route: "/timer",
  },
  {
    title: "Students",
    description: "Manage training groups",
    icon: "👥",
    route: "/students",
  },
  {
    title: "Class Planner",
    description: "Organise sessions and drills",
    icon: "📋",
    route: "/classes",
  },
  {
    title: "PT Bookings",
    description: "Book clients and view your calendar",
    icon: "📅",
    route: "/bookings",
  },
  {
    title: "Training Journal",
    description: "Record training notes",
    icon: "📓",
    route: "/journal",
  },
  {
    title: "Session History",
    description: "Review previous sessions",
    icon: "📊",
    route: "/history",
  },
  { title: "Coaches", description: "Manage coaching team", icon: "🥋", route: "/coaches" },
  { title: "Settings", description: "Timer defaults and data export", icon: "⚙", route: "/settings" },
] as const;

export default function HomeScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.heading}>COMBAT COACH</Text>

        <Text style={styles.title}>COACH TRACKER</Text>

        <Text style={styles.tagline}>
          TRAIN · COACH · IMPROVE
        </Text>

        {features.map((feature) => (
          <TouchableOpacity
            key={feature.title}
            style={styles.card}
            onPress={() => router.push(feature.route)}
          >
            <Text style={styles.icon}>{feature.icon}</Text>

            <View style={styles.cardContent}>
              <Text style={styles.cardTitle}>
                {feature.title}
              </Text>

              <Text style={styles.description}>
                {feature.description}
              </Text>
            </View>

            <Text style={styles.arrow}>›</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0D0D0D",
  },
  content: {
    padding: 24,
  },
  heading: {
    color: "#DC2626",
    fontSize: 38,
    fontWeight: "900",
    textAlign: "center",
  },
  title: {
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "900",
    textAlign: "center",
  },
  tagline: {
    color: "#A1A1AA",
    letterSpacing: 3,
    textAlign: "center",
    marginTop: 12,
    marginBottom: 36,
  },
  card: {
    backgroundColor: "#1A1A1A",
    borderRadius: 16,
    padding: 22,
    marginBottom: 16,
    flexDirection: "row",
    alignItems: "center",
    borderLeftWidth: 4,
    borderLeftColor: "#DC2626",
  },
  icon: {
    fontSize: 30,
    marginRight: 16,
  },
  cardContent: {
    flex: 1,
  },
  cardTitle: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "bold",
  },
  description: {
    color: "#A1A1AA",
    marginTop: 6,
  },
  arrow: {
    color: "#DC2626",
    fontSize: 30,
  },
});