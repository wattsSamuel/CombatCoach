import RecordsScreen, { Spec } from "../components/RecordsScreen";

const specs: Spec[] = [
  {
    key: "name",
    label: "Class name",
    required: true,
    multiline: false,
  },
  {
    key: "date",
    label: "Planned date",
    required: true,
    multiline: false,
    type: "date",
  },
  {
    key: "startTime",
    label: "Start time",
    required: true,
    multiline: false,
    type: "time",
  },
  {
    key: "endTime",
    label: "End time",
    required: true,
    multiline: false,
    type: "time",
  },
  {
    key: "coach",
    label: "Coach",
    required: false,
    multiline: false,
  },
  {
    key: "attendance",
    label: "Attendance notes / guests",
    required: false,
    multiline: true,
  },
  {
    key: "capacity",
    label: "Class capacity (optional)",
    required: false,
    multiline: false,
    numeric: true,
  },
  {
    key: "warmup",
    label: "Warm-up",
    required: false,
    multiline: true,
  },
  {
    key: "drills",
    label: "Drills and combinations",
    required: false,
    multiline: true,
  },
  {
    key: "sparring",
    label: "Sparring and cool-down",
    required: false,
    multiline: true,
  },
  {
    key: "duration",
    label: "Duration (minutes)",
    required: false,
    multiline: false,
  },
  {
    key: "notes",
    label: "Notes",
    required: false,
    multiline: true,
  },
];

export default function Screen() {
  return <RecordsScreen kind="classes" title="Class planner" specs={specs} />;
}
