import RecordsScreen from "../components/RecordsScreen";
const specs = [
  {
    "key": "name",
    "label": "Title",
    "required": true,
    "multiline": false
  },
  {
    "key": "date",
    "label": "Date (YYYY-MM-DD)",
    "required": true,
    "multiline": false
  },
  {
    "key": "student",
    "label": "Student or group",
    "required": false,
    "multiline": false
  },
  {
    "key": "technique",
    "label": "Technique development",
    "required": false,
    "multiline": true
  },
  {
    "key": "notes",
    "label": "Training notes and feedback",
    "required": true,
    "multiline": true
  }
];
export default function Screen(){return <RecordsScreen kind="journal" title="Training journal" specs={specs}/>;}
