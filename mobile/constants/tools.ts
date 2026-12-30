import { Ionicons } from "@expo/vector-icons";

export type ToolRoute =
  | "/combos"
  | "/timer"
  | "/students"
  | "/classes"
  | "/bookings"
  | "/journal"
  | "/history"
  | "/coaches"
  | "/drills"
  | "/padwork"
  | "/progress"
  | "/analytics"
  | "/packages"
  | "/gradings"
  | "/plans";

export type Tool = {
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  route: ToolRoute;
};

export const primaryTools: readonly Tool[] = [
  {
    title: "Combo Builder",
    description: "Build and save combinations",
    icon: "flash-outline",
    route: "/combos",
  },
  {
    title: "Round Timer",
    description: "Rounds, work, rest and intervals",
    icon: "stopwatch-outline",
    route: "/timer",
  },
  {
    title: "Students",
    description: "Profiles and training groups",
    icon: "people-outline",
    route: "/students",
  },
  {
    title: "Class Planner",
    description: "Organise classes, sessions and drills",
    icon: "clipboard-outline",
    route: "/classes",
  },
];

export const secondaryTools: readonly Tool[] = [
  {
    title: "Drill Library",
    description: "Save and organise training drills",
    icon: "library-outline",
    route: "/drills",
  },
  {
    title: "Analytics",
    description: "Sessions, attendance and trends",
    icon: "stats-chart-outline",
    route: "/analytics",
  },
  {
    title: "PT Bookings",
    description: "Book clients and view your calendar",
    icon: "calendar-outline",
    route: "/bookings",
  },
  {
    title: "Session History",
    description: "Review previous sessions",
    icon: "time-outline",
    route: "/history",
  },
  {
    title: "Training Journal",
    description: "Keep separate notes for sessions and ideas",
    icon: "journal-outline",
    route: "/journal",
  },
  {
    title: "PT Packages",
    description: "Purchases, credits and payments",
    icon: "card-outline",
    route: "/packages",
  },
  {
    title: "Training Plans",
    description: "Multi-week plans with steps",
    icon: "map-outline",
    route: "/plans",
  },
];
