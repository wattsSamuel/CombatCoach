import RecordsScreen from "../components/RecordsScreen";
const specs = [
  {
    "key": "name",
    "label": "Session name",
    "required": true,
    "multiline": false
  },
  {
    "key": "date",
    "label": "Date",
    "required": true,
    "multiline": false
  },
  {
    "key": "duration",
    "label": "Duration (minutes)",
    "required": false,
    "multiline": false
  },
  {
    "key": "attendance",
    "label": "Attendees",
    "required": false,
    "multiline": true
  },
  {
    "key": "notes",
    "label": "Notes",
    "required": false,
    "multiline": true
  }
];
export default function Screen(){return <RecordsScreen kind="history" title="Session history" specs={specs}/>;}
