import RecordsScreen, { Spec } from "../components/RecordsScreen";

const specs: Spec[] = [
  { key: "student", label: "Student", type: "student", required: true },
  { key: "grade", label: "Grade / level", required: true },
  { key: "date", label: "Graded on", type: "date", required: true },
  { key: "nextDue", label: "Next grading due", type: "date" },
  { key: "notes", label: "Notes", multiline: true },
];

export default function Screen() {
  return <RecordsScreen kind="gradings" title="Grading" specs={specs} />;
}
