import RecordsScreen from "../components/RecordsScreen";
const specs = [
  {
    "key": "name",
    "label": "Title",
    "required": false,
    "multiline": false
  },
  {
    "key": "date",
    "label": "Date",
    "type": "date" as const,
    "required": true,
    "multiline": false
  },
  {
    "key": "notes",
    "label": "Note",
    "required": true,
    "multiline": true
  }
];
export default function Screen(){return <RecordsScreen kind="journal" title="Training journal" specs={specs}/>;}
