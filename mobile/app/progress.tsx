import RecordsScreen, { Spec } from "../components/RecordsScreen";

const specs: Spec[] = [
  { key: "student", label: "Student", type: "student", required: true },
  { key: "date", label: "Date", type: "date", required: true },
  { key: "skill", label: "Skill area", options: ["Technique", "Fitness", "Timing", "Defence", "Clinch", "Sparring", "Mindset"] },
  { key: "rating", label: "Rating", options: ["1", "2", "3", "4", "5"] },
  { key: "notes", label: "Progress notes", multiline: true },
  { key: "attachments", label: "Photos and videos", type: "media" },
];

export default function Screen() {
  return <RecordsScreen kind="progress" title="Progress tracker" specs={specs} />;
}
