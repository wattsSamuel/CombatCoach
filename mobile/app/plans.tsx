import RecordsScreen, { Spec } from "../components/RecordsScreen";

const specs: Spec[] = [
  { key: "name", label: "Plan name", required: true },
  { key: "student", label: "Student", type: "student" },
  { key: "goal", label: "Goal", multiline: true },
  { key: "startDate", label: "Start date", type: "date" },
  { key: "endDate", label: "Target date", type: "date" },
  { key: "steps", label: "Steps (one per line)", multiline: true },
  { key: "doneSteps", label: "Steps completed", numeric: true },
  { key: "status", label: "Status", options: ["Active", "Completed", "Paused"] },
];

export default function Screen() {
  return <RecordsScreen kind="plans" title="Training plan" specs={specs} />;
}
