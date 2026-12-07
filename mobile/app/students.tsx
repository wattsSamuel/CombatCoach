import RecordsScreen from "../components/RecordsScreen";
const specs = [
  {
    "key": "name",
    "label": "Name",
    "required": true,
    "multiline": false
  },
  {
    "key": "status",
    "label": "Status",
    "options": ["Active", "Inactive"]
  },
  {
    "key": "level",
    "label": "Experience level",
    "required": false,
    "multiline": false
  },
  {
    "key": "group",
    "label": "Training group",
    "required": false,
    "multiline": false
  },
  {
    "key": "attendance",
    "label": "Attendance notes",
    "required": false,
    "multiline": true
  },
  {
    "key": "progress",
    "label": "Progress and feedback",
    "required": false,
    "multiline": true
  }
];
export default function Screen(){return <RecordsScreen kind="students" title="Students" specs={specs}/>;}
