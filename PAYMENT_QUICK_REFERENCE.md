# Payment Tracking Quick Reference

## What Was Completed

✅ **Payment Tracking System** - Fully functional earnings & payment management
- Track student PT package payments (amount, date, status)
- Track individual PT session payments (rate, status)
- View earnings reports with breakdowns
- Multi-currency support (GBP default, USD, EUR, AUD, CAD)
- Validation to prevent PT bookings without registered students

## Key Locations

### View Earnings
1. **Home Screen** → "FINANCES" section → Earnings overview
2. **Students Screen** → "EARNINGS" section → Detailed breakdown with all students

### Record Payments
1. **Student Details** → Edit student → "PT package" fields:
   - Sessions purchased
   - Payment status
   - Amount paid
   - Payment date

2. **PT Booking** → When creating/editing session:
   - Session rate (£)
   - Payment status (Paid/Unpaid)

### Change Currency
Settings → Currency → Select from (GBP/USD/EUR/AUD/CAD)

## Field Locations

**Student Record Fields (mobile/app/students.tsx:**
- `ptCredits` - Paid package sessions
- `ptPackageStart` - Package start date
- `ptPaid` - Payment status (Paid/Unpaid)
- `ptPaymentAmount` - Amount paid
- `ptPaymentDate` - Payment received date

**PT Booking Fields (mobile/app/bookings.tsx):**
- `rate` - Session rate
- `paymentStatus` - Payment status (Paid/Unpaid)

## Component Files

| Component | Location | Purpose |
|-----------|----------|---------|
| StudentPaymentInfo | `components/records/StudentPaymentInfo.tsx` | Show payment status per student |
| EarningsReport | `components/records/EarningsReport.tsx` | Display total earnings & breakdown |
| Currency Utils | `utils/currency.ts` | Format amounts in selected currency |

## How It Works

```
Settings (Currency) 
    ↓
Home Screen & Students Screen receive currency
    ↓
EarningsReport calculates from:
  - Student records (ptPaymentAmount, ptPaid)
  - Booking records (rate, paymentStatus)
    ↓
Display with selected currency symbol
```

## Validation Rules

- **PT Bookings:** Client must exist in student records
- **Payment Tracking:** Works with both Paid and Unpaid statuses
- **Currency:** Defaults to GBP, persists in settings

## Testing

All tests passing:
- ✅ TypeScript compilation
- ✅ Linting
- ✅ 24 component tests
- ✅ All utility tests

## Important Notes

1. The system tracks **both** student package payments AND individual session payments together
2. Currency symbol updates automatically when changed in settings
3. Per-session cost calculated as: `Amount Paid ÷ Sessions Purchased`
4. Overdue payments flagged when payment date is in the past
5. Students can only have PT sessions booked if they're in the student records
