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
    "key": "calendarColor",
    "label": "Calendar colour",
    "type": "color" as const
  },
  { "key": "phone", "label": "Phone number", "multiline": false },
  { "key": "email", "label": "Email address", "multiline": false },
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
  },
  {
    "key": "goal",
    "label": "Primary goal",
    "multiline": false
  },
  {
    "key": "goalTarget",
    "label": "Goal target date",
    "type": "date" as const
  },
  {
    "key": "nextMilestone",
    "label": "Next milestone",
    "multiline": false
  },
  {
    "key": "ptCredits",
    "label": "PT package: sessions purchased",
    "required": false,
    "multiline": false,
    "numeric": true
  },
  {
    "key": "ptPackageStart",
    "label": "PT package start date",
    "required": false,
    "multiline": false,
    "type": "date" as const
  },
  {
    "key": "ptPaid",
    "label": "PT package payment",
    "options": ["Paid", "Unpaid"]
  },
  {
    "key": "ptPaymentAmount",
    "label": "PT package amount paid (£)",
    "required": false,
    "multiline": false,
    "numeric": true
  },
  {
    "key": "ptPaymentDate",
    "label": "PT package payment date",
    "required": false,
    "multiline": false,
    "type": "date" as const
  },
  {
    "key": "mediaLinks",
    "label": "Technique video / photo links (one per line)",
    "required": false,
    "multiline": true,
    "type": "links" as const
  },
  {
    "key": "attachments",
    "label": "Photos and videos",
    "type": "media" as const
  }
];
export default function Screen(){return <RecordsScreen kind="students" title="Students" specs={specs}/>;}
