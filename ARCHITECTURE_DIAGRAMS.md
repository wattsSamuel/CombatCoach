# Coach View Architecture Diagram

## High-Level View Switch Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Home Screen (index.tsx)                 │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  Header                                                │  │
│  │  ┌──────────────────────┐  ┌────┐ ┌────┐             │  │
│  │  │  Greeting / Date     │  │👤  │ │🔍  │ │⚙️  │       │  │
│  │  │  "Good Morning Sam"  │  │View│ │Srch│ │Settings│  │  │
│  │  │                      │  │Tog │ │    │ │       │  │  │
│  │  └──────────────────────┘  └────┘ └────┘ └────┘  │  │
│  │                                   ↑                 │  │
│  │                             View Toggle Button      │  │
│  └────────────────────────────────────────────────────────┘  │
│                              │                               │
│                              ▼                               │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  Coach View State: boolean (default = true)           │  │
│  │  coachName: string (from Settings)                    │  │
│  │  weekEnd: date (today + 7 days)                       │  │
│  └────────────────────────────────────────────────────────┘  │
│                              │                               │
│                              ▼                               │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  Filtering Logic                                       │  │
│  │                                                        │  │
│  │  IF coachViewMode = TRUE:                             │  │
│  │  ├─ Filter bookings by coach name match              │  │
│  │  ├─ Filter classes by coach name match               │  │
│  │  └─ Limit to 7-day window                            │  │
│  │                                                        │  │
│  │  IF coachViewMode = FALSE:                            │  │
│  │  ├─ Show all bookings (no coach filter)               │  │
│  │  ├─ Show all classes (no coach filter)                │  │
│  │  └─ Limit to 7-day window                            │  │
│  └────────────────────────────────────────────────────────┘  │
│                              │                               │
│                              ▼                               │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  Schedule Display                                      │  │
│  │  ┌────────────────────────────────────────────────┐   │  │
│  │  │ Your schedule [COACH VIEW badge]              │   │  │
│  │  ├────────────────────────────────────────────────┤   │  │
│  │  │ TODAY                                          │   │  │
│  │  │  • 09:00 - PT Session (Filtered by coach)    │   │  │
│  │  │  • 11:00 - Training Class (Filtered by coach)│   │  │
│  │  │                                                │   │  │
│  │  │ UPCOMING (Next 7 days)                        │   │  │
│  │  │  • Tomorrow 10:00 - Class (Filtered)         │   │  │
│  │  │  • +2 days 14:00 - PT Session (Filtered)     │   │  │
│  │  └────────────────────────────────────────────────┘   │  │
│  └────────────────────────────────────────────────────────┘  │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

## Filtering Pipeline - Coach View

```
                    All Bookings/Classes
                            │
                            ▼
                   ┌──────────────────┐
                   │ Date Filter      │
                   │ today <= date <= │
                   │ today + 7 days   │
                   └──────────────────┘
                            │
                            ▼
                   ┌──────────────────┐
                   │ Coach Filter     │
                   │ coach.lower() == │
                   │ coachName.lower()│
                   └──────────────────┘
                            │
                            ▼
                   ┌──────────────────┐
                   │ Status Filter    │
                   │ (if applicable)  │
                   └──────────────────┘
                            │
                            ▼
                    Filtered Results
```

## Filtering Pipeline - All Data View

```
                    All Bookings/Classes
                            │
                            ▼
                   ┌──────────────────┐
                   │ Date Filter      │
                   │ today <= date <= │
                   │ today + 7 days   │
                   └──────────────────┘
                            │
                            ▼
                   ┌──────────────────┐
                   │ No Coach Filter  │
                   │ (all coaches)    │
                   └──────────────────┘
                            │
                            ▼
                   ┌──────────────────┐
                   │ Status Filter    │
                   │ (if applicable)  │
                   └──────────────────┘
                            │
                            ▼
                    Filtered Results
```

## State Management Flow

```
┌────────────────────────────────────────────────────────────────┐
│                    Component State                             │
├────────────────────────────────────────────────────────────────┤
│                                                                 │
│  coachViewMode: boolean ──────┐                                │
│  (toggles on button press)    │                                │
│                               ▼                                │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ useMemo: Filtering Logic                               │   │
│  │ Dependencies: coachViewMode, coachName, bookings...   │   │
│  └─────────────────────────────────────────────────────────┘   │
│                               │                                │
│                               ▼                                │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Computed Results:                                      │   │
│  │  - todayBookings[]                                    │   │
│  │  - nextBooking                                        │   │
│  │  - relevantClasses[]                                 │   │
│  │  - scheduleItems[]                                   │   │
│  │  - todayItems[]                                      │   │
│  │  - upcomingItems[]                                   │   │
│  └─────────────────────────────────────────────────────────┘   │
│                               │                                │
│                               ▼                                │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Rendered UI                                            │   │
│  │  - View Toggle Button (shows current mode)            │   │
│  │  - "COACH VIEW" Badge (if in coach view)             │   │
│  │  - Filtered Schedule Display                          │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└────────────────────────────────────────────────────────────────┘
```

## Data Flow Example - Booking Display

### Scenario: Coach "John Smith" viewing their schedule

```
Raw Data in Database:
├─ Booking 1: Coach="John Smith", Date=2026-12-08, Time=09:00
├─ Booking 2: Coach="Jane Doe", Date=2026-12-08, Time=10:00
├─ Booking 3: Coach="John Smith", Date=2026-12-15, Time=14:00
└─ Booking 4: Coach="John Smith", Date=2026-12-02, Time=11:00 (past)

                    ▼ Coach View Mode = TRUE ▼

Filter Step 1 - Today's Bookings (Date = 2026-12-08):
├─ Booking 1: Coach="John Smith" ✓
├─ Booking 2: Coach="Jane Doe" ✓
└─ (Bookings 3 & 4 filtered out - wrong date)

                    ▼ Coach Filter (coach="John Smith") ▼

Filter Step 2 - Coach Match:
├─ Booking 1: "John Smith".lower() == "John Smith".lower() ✓ INCLUDED
└─ Booking 2: "Jane Doe".lower() == "John Smith".lower() ✗ EXCLUDED

Upcoming Bookings (within 7 days, excluding today):
├─ Booking 3: Date=2026-12-15 (within 7 days) ✓ INCLUDED
└─ (Past bookings excluded)

Final Display:
┌────────────────────────────────────┐
│ Your schedule [COACH VIEW]         │
├────────────────────────────────────┤
│ TODAY                              │
│  • 09:00 - Booking 1 (by coach)   │
│                                    │
│ UPCOMING                           │
│  • 2026-12-15 14:00 - Booking 3   │
└────────────────────────────────────┘
```

## Component Dependency Tree

```
index.tsx (HomeScreen)
├── State Variables
│   ├── coachViewMode: boolean
│   ├── coachName: string
│   ├── bookings: Entry[]
│   ├── classes: Entry[]
│   └── ... other state
│
├── Computed Values (useMemo)
│   ├── weekEnd (addDays utility)
│   ├── todayBookings (filtered by date & coach)
│   ├── nextBooking (filtered by coach)
│   ├── relevantClasses (filtered by date, coach, 7-day)
│   ├── scheduleItems (combined)
│   ├── todayItems (filtered)
│   └── upcomingItems (filtered by date & weekEnd)
│
├── UI Components
│   ├── Header
│   │   ├── View Toggle Button
│   │   │   └── onClick: setCoachViewMode(!coachViewMode)
│   │   ├── Search Button
│   │   └── Settings Button
│   │
│   ├── Schedule Section
│   │   ├── "COACH VIEW" Badge (conditional)
│   │   ├── TODAY Group
│   │   │   └── renderItems(todayItems)
│   │   └── UPCOMING Group
│   │       └── renderItems(upcomingItems)
│   │
│   └── Additional Sections
│       ├── Summary Cards
│       ├── Follow-up Items
│       ├── Recent Activity
│       └── Tool Grid
│
└── Event Handlers
    ├── onToggleView: setCoachViewMode(!coachViewMode)
    ├── onCompleteItem: ...
    └── ... other handlers
```

## Time Window Visualization

```
Today (Day 0)        Day 7           Day 8 (Excluded)
    │                 │                   │
    ▼                 ▼                   ▼
    ├─────────┬───────┼───────────────────┤
    │ INCLUDED│       │   EXCLUDED        │
    │ 7-day   │       │   Beyond 7 days   │
    │ window  │       │                   │
    └─────────┴───────┴───────────────────┘

Schedule Display:
┌─────────────────────┐
│ TODAY               │
│ • Session 1         │
│ • Session 2         │
├─────────────────────┤
│ TOMORROW            │
│ • Session 3         │
├─────────────────────┤
│ IN 2 DAYS           │
│ • Session 4         │
├─────────────────────┤
│ ... (up to day 7)   │
├─────────────────────┤
│ DAY 8+              │
│ (Not shown in       │
│  home view)         │
└─────────────────────┘
```

## Code Structure (Simplified)

```typescript
// State
const [coachViewMode, setCoachViewMode] = useState(true);
const weekEnd = useMemo(() => addDays(today, 7), [today]);

// Filtering
const todayBookings = useMemo(() => {
  return bookings
    .filter(b => b.date === today)
    .filter(b => !coachViewMode || b.coach === coachName);
}, [bookings, today, coachViewMode, coachName]);

const relevantClasses = useMemo(() => {
  return classes
    .filter(c => c.date >= today && c.date <= weekEnd)
    .filter(c => !coachViewMode || c.coach === coachName);
}, [classes, today, weekEnd, coachViewMode, coachName]);

// UI
<TouchableOpacity onPress={() => setCoachViewMode(!coachViewMode)}>
  <Ionicons 
    name={coachViewMode ? "person-outline" : "people-outline"} 
  />
</TouchableOpacity>

{coachViewMode && <Badge>COACH VIEW</Badge>}

{renderItems(todayItems)}
{renderItems(upcomingItems)}
```
