# Payment Tracking Features - User Guide

## 1. Tracking Student PT Package Payments

### In the Student Record
When viewing or editing a student, you'll now see:

**Payment Fields:**
- **PT package amount paid ($)** - Enter how much the student paid
- **PT package payment date** - Select when payment was received
- **PT package payment** - Set status to "Paid" or "Unpaid" (existing field)
- **PT package: sessions purchased** - Number of sessions in package

**Example:**
```
Name: John Smith
PT package: sessions purchased: 10
PT package start date: 2026-12-01
PT package amount paid ($): 500.00
PT package payment date: 2026-12-01
PT package payment: Paid
```

### Payment Info Display
Below the student's attendance records, you'll see a **Payment Details** card showing:
- Payment Status (Paid/Unpaid badge)
- Amount Paid ($500.00)
- Per Session rate ($50.00/session)
- Payment date

---

## 2. Tracking Individual PT Session Payments

### In Booking Records
When creating or editing a PT booking, fill in:

**New Fields:**
- **Session rate ($)** - What you charged for this session
- **Payment status** - Mark as "Paid" or "Unpaid"

**Example PT Booking:**
```
Client: John Smith
Date: 2026-12-15
Time: 10:00
Duration: 60 minutes
Session rate ($): 75.00
Payment status: Unpaid
```

---

## 3. Earnings Report - Home Screen

### Location
**Home Screen → FINANCES Section → Earnings Overview**

### What You See

**Summary Cards:**
```
┌─────────────────────────┐
│   Total Earnings        │   Outstanding
│   $2,750.00             │   $650.00
│   12 paid               │   5 unpaid
└─────────────────────────┘
```

### Payment Breakdown Table
Shows all payments sorted by date (newest first):

```
Client Name                Amount    Status   Date
─────────────────────────────────────────────────────
John Smith (Session)       $75.00    Unpaid   2026-12-15
Sarah Johnson              $400.00   Paid     2026-12-10
Mike Davis (Session)       $60.00    Paid     2026-12-09
Lisa Chen                  $500.00   Paid     2026-12-05
```

**Features:**
- Each row shows student/client name
- "(Session)" label appears for individual session payments
- Color-coded status (green=Paid, orange=Unpaid)
- Date of payment/booking
- Sorted chronologically for easy reference

---

## 4. Student Page - Payment Info

### Location
**Navigation → Students → Select a Student → Payment Details Section**

### What You See

**Payment Status Box:**
```
Payment Status: Unpaid ⚠️ (if overdue)
```

**Three Metric Boxes:**
```
┌──────────────┬──────────────┬──────────────┐
│ Payment      │ Amount Paid  │ Per Session  │
│ Status       │              │              │
│              │              │              │
│ Unpaid       │ $500.00      │ $50.00       │
│              │ 10 sessions  │              │
└──────────────┴──────────────┴──────────────┘
```

**Additional Info:**
- Payment Date (if recorded): 2026-12-01
- Overdue warning (if payment due date passed)

---

## 5. How Outstanding Payments Are Calculated

### What Counts as Outstanding?
1. **Student Packages**
   - PT package amount marked as "Unpaid"
   - Example: $500 package listed as unpaid

2. **Individual Sessions**
   - PT bookings with "rate" set and "Payment status" = "Unpaid"
   - Example: $75 session marked unpaid

### Formula
```
Total Outstanding = 
  (Unpaid Student Package Amounts) + 
  (Unpaid Individual Session Rates)

Outstanding Count = 
  (Unpaid Package Records) + 
  (Unpaid Session Records)
```

### Example Calculation
```
Student Packages:
- John Smith: $500 (Unpaid)
- Sarah Johnson: $400 (Paid)
- Mike Davis: $300 (Unpaid)

Individual Sessions:
- Alex Brown Session: $75 (Unpaid)
- Lisa Chen Session: $60 (Paid)

Total Outstanding = $500 + $300 + $75 = $875.00
Outstanding Count = 3 unpaid items
```

---

## 6. Workflow Example

### Scenario: Tracking a New Client's PT Package

**Step 1: Add the Student**
Navigate to Students → Add new student
- Name: Jenny Walsh
- Status: Active
- Save

**Step 2: Record the Package Sale**
Edit the student record and fill:
- PT package: sessions purchased: 8
- PT package start date: 2026-12-15
- PT package amount paid ($): 400.00
- PT package payment date: 2026-12-15
- PT package payment: Paid

**Step 3: Book Individual Sessions (Optional)**
Navigate to Bookings → Book PT session
- Client: Jenny Walsh
- Date: 2026-12-16
- Time: 10:00
- Duration: 60
- Session rate ($): 50.00
- Payment status: Paid
- Save

**Step 4: Check Earnings Report**
Home Screen → FINANCES → Earnings Overview
- Total Earnings increases by $400 (package) + $50 (session)
- Shows breakdown of all payments
- Color-coded for quick scanning

**Step 5: Mark Payment Received**
If a session is later paid:
Edit Booking → Change Payment status from "Unpaid" to "Paid"
- Outstanding amount decreases
- Payment moves to paid column in report

---

## 7. Color Reference

### Payment Status Colors

**Paid** (Green)
- Background: Light green
- Text: Bright green
- Meaning: Payment has been received

**Unpaid** (Orange/Amber)
- Background: Light orange
- Text: Bright orange
- Meaning: Payment is still outstanding
- May show ⚠️ warning if overdue

---

## 8. Tips for Accurate Tracking

1. **Record payment date** - Use the payment date field, not booking date
2. **Update status promptly** - Change "Unpaid" to "Paid" when money is received
3. **Track individual sessions** - Add session rate to bookings for detailed earnings
4. **Monitor the dashboard** - Check earnings report weekly for outstanding amounts
5. **Follow up on unpaid** - Use outstanding total to know who owes money

---

## 9. Data Entry Best Practices

**For Student Packages:**
- Enter amount paid = total package cost (not per session)
- Set payment date = when you received full payment
- Use "Paid"/"Unpaid" status to flag payment state

**For Individual Sessions:**
- Enter session rate = what you charged for that specific session
- Set payment status immediately when booking
- Update status when payment is received

**Example of correct entry:**
```
Student: John Smith
Package: 10 sessions @ $500 total
Payment date: 2026-12-01
Status: Paid
✓ Recorded in Student Payment Info

Session booking: John Smith on 2026-12-15
Rate: $50 (part of the package)
Payment status: Paid (since package was paid)
✓ Recorded in Bookings with individual session tracking
```
