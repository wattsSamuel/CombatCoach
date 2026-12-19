import { buildPublicSlots } from "../../services/publicBooking";

jest.mock("../../services/supabase", () => ({
  createSyncClient: jest.fn(),
  getCloudClient: jest.fn(),
  getCloudProjectUrl: jest.fn(),
}));

it("uses explicit PT availability as a date-specific override", () => {
  const slots = buildPublicSlots(
    {
      coachAvailabilityEnabled: "true",
      availability1Enabled: "true",
      availability0Enabled: "false",
      availability1Start: "09:00",
      availability1End: "17:00",
      publicBookingDurationMinutes: "60",
      publicBookingIncrementMinutes: "60",
      publicBookingWindowDays: "1",
    },
    [],
    [],
    new Date(2025, 0, 5, 8, 0),
    [{
      id: "availability-1",
      fields: {
        date: "2025-01-06",
        startTime: "12:00",
        endTime: "14:00",
      },
    }]
  );

  expect(slots).toHaveLength(2);
  expect(slots.map(slot => new Date(slot.startsAt).getHours())).toEqual([12, 13]);
});
