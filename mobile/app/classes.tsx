import RecordsScreen from "../components/RecordsScreen";
const specs = [
  {
    "key": "name",
    "label": "Class name",
    "required": true,
    "multiline": false
  },
  {
    "key": "date",
    "label": "Planned date (YYYY-MM-DD)",
    "required": true,
    "multiline": false
  },
  {
    "key": "coach",
    "label": "Coach",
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
    "label": "Drills and combinations",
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
    "key": "duration",
    "label": "Duration (minutes)",
    "required": false,
    "multiline": false
  },
  {
    "key": "notes",
    "label": "Notes",
    "required": false,
    "multiline": true
  }
];
export default function Screen(){return <RecordsScreen kind="classes" title="Class planner" specs={specs}/>;}
