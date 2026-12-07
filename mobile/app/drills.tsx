import RecordsScreen, { Spec } from "../components/RecordsScreen";

const specs: Spec[] = [
  { key: "name", label: "Drill name", required: true },
  {
    key: "category",
    label: "Category",
    options: ["Pad work", "Bag work", "Clinch", "Sparring", "Footwork", "Conditioning", "Warm-up", "Other"],
  },
  { key: "duration", label: "Duration (minutes)", numeric: true },
  { key: "equipment", label: "Equipment" },
  { key: "instructions", label: "Instructions", multiline: true },
  { key: "notes", label: "Coaching notes", multiline: true },
];

export default function Screen() {
  return <RecordsScreen kind="drills" title="Drill library" specs={specs} />;
}
