# Payment Tracking and Earnings Report Updates

## Overview
Updated the CombatCoach app to include comprehensive payment tracking and earnings reporting for PT sessions and student packages.

## Changes Made

### 1. **Student Payment Fields** (`mobile/app/students.tsx`)
Added new fields to track PT package payments:
- **PT package amount paid ($)** - Numeric field to record payment amount
- **PT package payment date** - Date picker for when payment was received

These fields complement the existing:
- `ptPaid` - Status (Paid/Unpaid)
- `ptCredits` - Number of sessions purchased
- `ptPackageStart` - Package start date

### 2. **PT Session Payment Fields** (`mobile/app/bookings.tsx`)
Added new fields to individual PT bookings:
- **Session rate ($)** - Numeric field for session cost
- **Payment status** - Dropdown (Paid/Unpaid) to mark payment status

These fields track payment for individual sessions in addition to package payments.

### 3. **Student Payment Info Component** (`mobile/components/records/StudentPaymentInfo.tsx`)
New component displaying student PT payment details:
- **Payment Status** - Visual indicator (Paid/Unpaid with color coding)
- **Amount Paid** - Total amount paid for PT package with session count
- **Per Session Cost** - Calculated rate (amount ÷ sessions)
- **Payment Date** - When the payment was received
- Overdue payment warning (if applicable)

**Styling Features:**
- Color-coded status badges (green for paid, orange for unpaid)
- Responsive grid layout for payment metrics
- Clear typography hierarchy
- Accessible to screen readers

### 4. **Earnings Report Component** (`mobile/components/records/EarningsReport.tsx`)
Comprehensive earnings dashboard showing:

**Summary Metrics:**
- **Total Earnings** - Sum of all paid PT sessions and packages
- **Outstanding** - Sum of all unpaid PT sessions and packages
- Shows count of paid/unpaid items

**Payment Breakdown Table:**
- Lists all PT payments from both student packages and individual sessions
- Each entry shows:
  - Student/client name
  - Amount ($ format)
  - Payment status (Paid/Unpaid)
  - Type badge (Session vs Package)
  - Payment date
- Sorted by date (newest first)
- Color-coded status badges

**Data Sources:**
- Student payment records (from student.ptPaymentAmount)
- Individual PT session bookings (from booking.rate)
- Automatically calculates outstanding amounts

### 5. **Color Scheme Updates** (`mobile/constants/colours.ts`)
Added `warning` color to both light and dark themes:
- **Dark theme:** `#F59E0B` (amber)
- **Light theme:** `#EA580C` (orange-red)

Used for:
- Unpaid payment indicators
- Outstanding balance highlights

### 6. **Home Screen Integration** (`mobile/app/index.tsx`)
Added Earnings Report to the home screen dashboard:
- New **FINANCES** section showing earnings overview
- Displays comprehensive payment summary
- Includes both student packages and individual session payments
- Positioned above recent activity section for quick access

### 7. **Student Record View Enhancement** (`mobile/components/RecordsScreen.tsx`, `mobile/components/records/StudentSections.tsx`)
Integrated StudentPaymentInfo component into student detail view:
- Payment information displays prominently in student records
- Shows payment history and outstanding amounts
- Helps coaches quickly see payment status when viewing student profiles

## User Experience Features

### Profile Styling Improvements
1. **Clear Payment Status** - Visual badges make payment status immediately obvious
2. **Financial Summary** - Dashboard shows total earnings and outstanding amounts at a glance
3. **Detailed Breakdown** - See payment history with dates and amounts
4. **Color Coding** - Green for paid, orange for unpaid/outstanding

### Outstanding Payment Tracking
- Automatically includes unpaid individual PT session rates
- Combines with unpaid student package amounts
- Shows total amount owed by all students
- Helps identify payment follow-ups needed

### Accessibility
- All components include proper accessibility labels
- Color-coded information has text labels for clarity
- Responsive design works on all screen sizes
- Clear typography with proper contrast ratios

## Data Structure

### Student Record
```
{
  ptPaid: "Paid" | "Unpaid",
  ptPaymentAmount: "100.00",
  ptPaymentDate: "2026-12-09",
  ptCredits: "10",
  ptPackageStart: "2026-12-01"
}
```

### Booking Record
```
{
  rate: "50.00",
  paymentStatus: "Paid" | "Unpaid",
  client: "John Doe",
  date: "2026-12-09",
  time: "10:00"
}
```

## Next Steps (Optional Enhancements)
1. Add payment history/receipt generation
2. Add invoice creation functionality
3. Payment reminders/notifications for outstanding amounts
4. Payment method tracking (cash, card, check, etc.)
5. Monthly/quarterly earnings reports
6. Export earnings data to CSV
7. Payment reconciliation tools

## Testing Checklist
- [ ] Add a PT package payment to a student and verify it appears in earnings report
- [ ] Add a booked PT session with a rate and verify it appears in earnings report
- [ ] Mark a payment as "Paid" and verify totals update correctly
- [ ] Check home screen earnings overview displays correctly
- [ ] View student detail page and verify payment info displays
- [ ] Test with both light and dark themes
- [ ] Verify color contrast for accessibility
