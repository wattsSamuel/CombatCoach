import RecordsScreen, { Spec } from "../components/RecordsScreen";

const specs: Spec[] = [
  { key: "student", label: "Student", type: "student", required: true },
  { key: "date", label: "Purchase date", type: "date", required: true },
  { key: "sessions", label: "Sessions purchased", numeric: true, required: true },
  { key: "amount", label: "Amount paid", numeric: true },
  { key: "paid", label: "Payment", options: ["Paid", "Unpaid"] },
  { key: "notes", label: "Notes", multiline: true },
];

export default function Screen() {
  return <RecordsScreen kind="packages" title="PT package purchase" specs={specs} />;
}
