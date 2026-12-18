import { calendarEventForEntry } from "../../utils/calendarIntegration";

jest.mock("expo-calendar", () => ({
  EntityTypes: { EVENT: "event" },
}));

describe("calendar event conversion", () => {
  it("uses the booked local time and duration for PT sessions", () => {
    const event = calendarEventForEntry(
      {
        id: "booking-1",
        fields: {
          client: "Sam",
          date: "2025-03-01",
          time: "09:30",
          duration: "45",
          sessionGoal: "Footwork",
        },
      },
      "PT",
      "Taylor"
    );

    expect(event.title).toBe("PT: Sam");
    expect(event.startDate).toEqual(new Date(2025, 2, 1, 9, 30));
    expect(event.endDate).toEqual(new Date(2025, 2, 1, 10, 15));
    expect(event.notes).toBe("Coach: Taylor\nFocus: Footwork");
  });

  it("uses a class end time and rejects non-positive ranges", () => {
    const event = calendarEventForEntry(
      {
        id: "class-1",
        fields: {
          name: "Pads",
          date: "2025-03-01",
          startTime: "18:00",
          endTime: "19:15",
        },
      },
      "Class"
    );
    expect(event.endDate).toEqual(new Date(2025, 2, 1, 19, 15));

    expect(() => calendarEventForEntry(
      {
        id: "class-2",
        fields: {
          name: "Invalid",
          date: "2025-03-01",
          startTime: "18:00",
          endTime: "17:00",
        },
      },
      "Class"
    )).toThrow("The calendar end time must be after the start time.");
  });
});
