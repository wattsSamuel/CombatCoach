# Coach View - User Guide

## Overview
The CombatCoach app now features two viewing modes to help you manage your schedule more effectively:

- **👤 Coach View** (Default) - See only YOUR classes and PT sessions
- **👥 All Data View** - See all classes and PT sessions in the system

## Accessing the View Toggle

The view switcher is above the bottom navigation bar. It shows the active view and is available across screens.

### Visual Indicators

#### Coach View (Active)
- **Icon:** Single person icon 👤
- **Label:** "Coach View"

#### All Data View (Active)
- **Icon:** Multiple people icon 👥
- **Label:** "All Data View"

Coaches and Gradings are available only in Coach View. Switching to All Data View while on either screen returns you to an available screen. This is a navigation preference, not an access-control feature.

## How Coach View Works

### What Gets Filtered

When you're in **Coach View**, the app shows only:

1. **PT Sessions** - Bookings where the "Coach" field matches your name
2. **Classes** - Classes where the "Coach" field matches your name
3. **Time Window** - Only events scheduled for the next 7 days

### What Stays the Same

Regardless of view mode:
- Students list is always complete
- Other tools and features remain available
- The 7-day time limit applies to both views
- Full-schedule pages (when you tap "View full schedule") show all data

## Switching Between Views

1. Look above the bottom navigation bar
2. Tap "Switch view"
3. The view instantly switches and updates the displayed schedule

**Example Flow:**
```
Coach View (Active)
   ↓
Tap Toggle Button
   ↓
All Data View (Active)
   ↓
Tap Toggle Button
   ↓
Coach View (Active)
```

## Why Coach View?

### Benefits for Coaches

✅ **Focus**: See only your assigned classes and sessions
✅ **Clarity**: Avoid distraction from other coaches' schedules  
✅ **Efficiency**: Quick planning for your week ahead
✅ **Accountability**: Clear view of your teaching commitments

### When to Use All Data View

Switch to **All Data View** when you need to:
- See the complete schedule across all coaches
- Find time slots for new bookings
- Manage facility-wide scheduling
- Coordinate with other coaches
- View substitute instructor sessions

## Important Notes

### Coach Name Matching
- Your "Coach Name" in Settings must match the name entered in the class/booking "Coach" field
- Matching is **case-insensitive** (e.g., "John Smith" matches "john smith")
- If the Coach field or your Settings name is empty, the current schedule filter does not exclude that item
- Choose a saved coach when creating or editing classes or PT bookings

### 7-Day Window
Both views are limited to show only events within the next 7 days:
- Today counts as day 1
- Shows up to 7 days from now
- Prevents overwhelming amount of data
- Use "View full schedule" link for older or further events

### Today's Schedule
If there are sessions scheduled for today, they appear at the top in a "TODAY" section, followed by upcoming days.

### Updating an appointment
Tap a home schedule card or its **Edit** button, or select a date in the schedule and tap **Edit** on a PT session or **Edit class** on a class. Change the details and choose **Update**. Editing a weekly series changes only the selected occurrence.

## Technical Requirements for Coach View to Work

1. **Coach Name Set**: Go to Settings and enter your name
2. **Coach Field Populated**: When creating classes/PT sessions, fill in the "Coach" field with your name
3. **Name Match**: The name in Coach field must match your name in Settings (case doesn't matter)

## Troubleshooting

### "I don't see my classes/bookings in Coach View"

**Possible causes:**
1. ❌ Coach name not set in Settings → Go to Settings and enter your name
2. ❌ Coach field not filled in when creating the class/booking → Edit the class/booking and add your name in the "Coach" field
3. ❌ Name spelling doesn't match → Check that the spelling in both places is identical (or at least very similar)
4. ❌ Event is older than 7 days → Switch to All Data View, or use full schedule pages

**Solution:**
1. Go to Settings and confirm your name is entered
2. Go to each class/booking and verify the Coach field matches your name exactly
3. If needed, re-enter your name consistently

### "I want to see ALL classes even in Coach View"

**Solution:**
- Tap the view toggle button to switch to **All Data View**
- In All Data View, all classes are shown (within the 7-day window)

### "Can I change the 7-day time window?"

**Current Implementation:**
- The 7-day window is fixed to keep the schedule focused
- You can tap "View full schedule" to see all events beyond 7 days

**Future Enhancement:**
- Options for 7-day, 2-week, or 1-month views may be added

## Summary

| Feature | Coach View | All Data View |
|---------|-----------|---------------|
| Shows Your Classes | ✅ Yes | ✅ Yes |
| Shows Your Bookings | ✅ Yes | ✅ Yes |
| Shows Other Coaches' Items | ❌ No | ✅ Yes |
| Time Window | 7 days | 7 days |
| View Toggle Icon | 👤 | 👥 |
| Active view label | Coach View | All Data View |
| Coaches and Gradings | ✅ Available | ❌ Hidden |

---

**Need more help?** Check the app settings or the full implementation documentation.
