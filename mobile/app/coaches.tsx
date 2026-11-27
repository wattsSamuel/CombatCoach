import RecordsScreen from "../components/RecordsScreen";
const specs = [
  {
    "key": "name",
    "label": "Name",
    "required": true,
    "multiline": false
  },
  {
    "key": "speciality",
    "label": "Speciality",
    "required": false,
    "multiline": false
  },
  {
    "key": "assignments",
    "label": "Class assignments",
    "required": false,
    "multiline": true
  },
  {
    "key": "notes",
    "label": "Coaching notes",
    "required": false,
    "multiline": true
  }
];
export default function Screen(){return <RecordsScreen kind="coaches" title="Coaches" specs={specs}/>;}
