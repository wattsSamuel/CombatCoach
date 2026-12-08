# Coach View Implementation Summary

## Overview
The app now supports two distinct views to help coaches manage their schedules and classes more effectively:

1. **Coach View (Default)** - Shows only classes and PT sessions assigned to the current coach
2. **All Data View** - Shows all classes and PT sessions in the system

Additionally, the upcoming schedule is now limited to the next 7 days to keep the interface focused and actionable.

## Changes Made

### 1. Added View Toggle State
**File:** `mobile/app/index.tsx`

- Added new state variable: `coachViewMode` (default: `true`)
  - Tracks whether the app is in Coach View or All Data View mode
  - Defaults to Coach View for first-time users

### 2. Import Additional Utilities
**File:** `mobile/app/index.tsx`

- Imported `addDays` from `../utils/coaching` to calculate week-end dates
  - Used to limit the upcoming schedule to 7 days

### 3. Enhanced Schedule Filtering Logic
**File:** `mobile/app/index.tsx`

#### Today's Bookings Filter:
```typescript
const todayBookings = useMemo(() => {
  return (bookings ?? [])
    .filter((booking) => {
      if (booking.fields.date !== today) return false;
      if (coachViewMode && coachName && booking.fields.coach) {
        return booking.fields.coach.toLowerCase() === coachName.toLowerCase();
      }
      return true;
    })
    .sort((left, right) =>
      (left.fields.time ?? "").localeCompare(right.fields.time ?? "")
    );
}, [bookings, today, coachViewMode, coachName]);
```

**Features:**
- Filters to today's date only
- When in Coach View, only shows bookings where the coach name matches the current user's name
- Case-insensitive comparison for coach names
- Maintains chronological sorting

#### Next Booking Filter:
```typescript
const nextBooking = useMemo(
  () => {
    const filtered = (bookings ?? []).filter((booking) => {
      if (booking.fields.status === "Completed") return false;
      if (coachViewMode && coachName && booking.fields.coach) {
        return booking.fields.coach.toLowerCase() === coachName.toLowerCase();
      }
      return true;
    });
    return nextUpcomingBooking(filtered, currentTime);
  },
  [bookings, currentTime, coachViewMode, coachName]
);
```

**Features:**
- Filters out completed bookings
- In Coach View, only shows the next uncompleted booking assigned to the current coach
- In All Data View, shows the next uncompleted booking for any coach

#### Relevant Classes Filter with 7-Day Limit:
```typescript
const relevantClasses = useMemo(() => {
  return (classes ?? [])
    .filter((classEntry) => {
      const date = classEntry.fields.date ?? "";
      if (!isValidDate(date) || date < today) return false;
      if (date > weekEnd) return false;  // NEW: Limits to next 7 days
      if (classEntry.fields.status !== "Completed" && date === today) return true;
      return classEntry.fields.status !== "Completed" && date !== today;
    })
    .filter((classEntry) => {
      if (coachViewMode && coachName && classEntry.fields.coach) {
        return classEntry.fields.coach.toLowerCase() === coachName.toLowerCase();
      }
      return true;
    })
    .sort((left, right) =>
      (left.fields.date ?? "").localeCompare(right.fields.date ?? "")
    );
}, [classes, today, weekEnd, coachViewMode, coachName]);
```

**Features:**
- Filters past dates (before today)
- **NEW:** Filters future dates beyond 7 days (`date > weekEnd`)
- In Coach View, only shows classes assigned to the current coach
- Maintains chronological sorting

#### Updated Upcoming Items Filter:
```typescript
const upcomingItems = scheduleItems.filter((item) => item.date !== today && item.date <= weekEnd);
```

**Features:**
- Shows only future items (not today)
- NEW: Limits to 7-day window with `item.date <= weekEnd`

### 4. View Toggle Button in Header
**File:** `mobile/app/index.tsx`

Added a new toggle button in the top-right header area that:
- Shows a person icon when in Coach View (highlighted in primary color)
- Shows a people icon when in All Data View (neutral styling)
- Toggles between views on press
- Has accessible labels for screen readers

```typescript
<TouchableOpacity
  accessibilityRole="button"
  accessibilityLabel={coachViewMode ? "Switch to all data view" : "Switch to coach view"}
  onPress={() => setCoachViewMode(!coachViewMode)}
  activeOpacity={0.75}
  style={[
    styles.settingsButton,
    { 
      backgroundColor: coachViewMode ? colors.primary : colors.card,
      borderColor: coachViewMode ? colors.primary : colors.border,
    },
  ]}
>
  <Ionicons 
    name={coachViewMode ? "person-outline" : "people-outline"} 
    size={22} 
    color={coachViewMode ? "#FFFFFF" : colors.text} 
  />
</TouchableOpacity>
```

### 5. Coach View Badge
**File:** `mobile/app/index.tsx`

Added a visual badge next to "Your schedule" heading that displays "COACH VIEW" when in Coach View mode:

```typescript
{coachViewMode && (
  <View
    style={{
      backgroundColor: colors.primary,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 6,
    }}
  >
    <Text style={{ fontSize: 11, fontWeight: "600", color: "#FFFFFF" }}>
      COACH VIEW
    </Text>
  </View>
)}
```

**Features:**
- Only visible when Coach View is active
- Uses primary color for consistency
- Clear visual indicator of the current view mode

## How It Works

### Coach View (Default)
When the user is in Coach View:

1. **PT Bookings:** Only bookings where the `coach` field matches the current user's `coachName` are displayed
2. **Classes:** Only classes where the `coach` field matches the current user's `coachName` are displayed
3. **Time Limit:** Only events within the next 7 days are shown
4. **Visual Indicator:** A "COACH VIEW" badge appears next to the schedule heading
5. **Button State:** The view toggle button is highlighted in the primary color with a person icon

### All Data View
When the user switches to All Data View:

1. **PT Bookings:** All PT bookings are displayed (coach filter is removed)
2. **Classes:** All classes are displayed (coach filter is removed)
3. **Time Limit:** Only events within the next 7 days are shown (this limit remains active)
4. **Visual Indicator:** No badge is displayed
5. **Button State:** The view toggle button uses neutral styling with a people icon

## Technical Details

### Data Structure
The filtering relies on these field values:
- `booking.fields.coach` - Coach name for PT sessions (string)
- `classEntry.fields.coach` - Coach name for classes (string)
- Settings field `coachName` - Current user's name (loaded from app settings)
- `booking.fields.date` - Date in YYYY-MM-DD format
- `classEntry.fields.date` - Date in YYYY-MM-DD format

### Performance Considerations
- All filtering is done with `useMemo` hooks to prevent unnecessary re-renders
- Filters are only recalculated when dependencies change:
  - `coachViewMode` - when user toggles the view
  - `coachName` - when user updates their name in settings
  - Booking/class data
  - Current time

### Case Sensitivity
Coach name matching is case-insensitive (using `.toLowerCase()`) to handle various name entry formats.

## User Benefits

1. **Coach Focus:** Coaches can focus only on their own classes and PT sessions by default
2. **Cleaner Dashboard:** Shows only relevant data for the next week, reducing cognitive load
3. **Flexibility:** Can quickly switch to view all data when needed
4. **Better Planning:** 7-day window helps coaches plan their upcoming week effectively
5. **Clear Indication:** Visual badge makes it obvious which view mode is active

## Future Enhancements

Possible improvements:
- Persist the view mode preference to local storage
- Add filtering by student or class type in Coach View
- Extend the time window option (e.g., 7 days, 2 weeks, 1 month)
- Add a PT count indicator to the toggle button
- Create a separate "Assigned to Me" section in All Data View
