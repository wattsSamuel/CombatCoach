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
    "type": "date" as const,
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
    "key": "warmup",
    "label": "Warm-up",
    "required": false,
    "multiline": true
  },
  {
    "key": "drills",
    "label": "Drills and combinations taught",
    "required": false,
    "multiline": true
  },
  {
    "key": "sparring",
    "label": "Sparring and cool-down",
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
