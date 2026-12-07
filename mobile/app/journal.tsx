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
    "label": "Date",
    "type": "date" as const,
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
  },
  {
    "key": "mediaLinks",
    "label": "Video / photo links (one per line)",
    "required": false,
    "multiline": true,
    "type": "links" as const
  }
];
export default function Screen(){return <RecordsScreen kind="journal" title="Training journal" specs={specs}/>;}
