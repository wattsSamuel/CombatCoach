import RecordsScreen, { Spec } from "../components/RecordsScreen";

const specs: Spec[] = [
  { key: "name", label: "Padwork session name", required: true },
  { key: "student", label: "Student", type: "student" },
  { key: "rounds", label: "Rounds", numeric: true },
  { key: "roundLength", label: "Round length (minutes)", numeric: true },
  { key: "focus", label: "Focus", options: ["Punch combos", "Kicks", "Knees and elbows", "Defence and counters", "Conditioning", "Mixed"] },
  { key: "structure", label: "Round-by-round plan", multiline: true },
  { key: "notes", label: "Notes", multiline: true },
];

export default function Screen() {
  return <RecordsScreen kind="padwork" title="Pad work" specs={specs} />;
}
