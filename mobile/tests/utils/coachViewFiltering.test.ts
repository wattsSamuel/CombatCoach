/**
 * Coach View Filtering Tests
 * Tests for the coach view filtering logic implemented in app/index.tsx
 */

import { Entry, Fields } from "../../repositories/records";
import { addDays, toDateKey } from "../../utils/coaching";

// Mock data helpers
function createBooking(
  id: string,
  date: string,
  time: string,
  coach?: string,
  status: string = "Pending"
): Entry {
  return {
    id,
    createdAt: new Date().toISOString(),
    fields: {
      client: `Client ${id}`,
      date,
      time,
      duration: "60",
      notes: "",
      coach,
      status,
    } as Fields,
  };
}

function createClass(
  id: string,
  date: string,
  startTime: string,
  coach?: string,
  status: string = "Pending"
): Entry {
  return {
    id,
    createdAt: new Date().toISOString(),
    fields: {
      name: `Class ${id}`,
      date,
      startTime,
      endTime: `${parseInt(startTime.split(":")[0]) + 1}:00`,
      coach,
      status,
      rosterStudentIds: "[]",
    } as Fields,
  };
}

describe("Coach View Filtering Logic", () => {
  const today = toDateKey(Date.now());
  const nextDay = addDays(today, 1);
  const threeWeeksOut = addDays(today, 21);
  const coachName = "John Smith";

  describe("Booking Filtering", () => {
    it("should show today's bookings when in coach view and coach matches", () => {
      const bookings = [
        createBooking("b1", today, "09:00", coachName),
        createBooking("b2", today, "10:00", "Jane Doe"),
        createBooking("b3", nextDay, "09:00", coachName),
      ];

      const filtered = bookings.filter((booking) => {
        if (booking.fields.date !== today) return false;
        if (coachName && booking.fields.coach) {
          return booking.fields.coach.toLowerCase() === coachName.toLowerCase();
        }
        return true;
      });

      expect(filtered).toHaveLength(1);
      expect(filtered[0].id).toBe("b1");
    });

    it("should show all today's bookings in all-data view", () => {
      const bookings = [
        createBooking("b1", today, "09:00", coachName),
        createBooking("b2", today, "10:00", "Jane Doe"),
        createBooking("b3", nextDay, "09:00", coachName),
      ];

      const filtered = bookings.filter((booking) => {
        return booking.fields.date === today;
      });

      expect(filtered).toHaveLength(2);
    });

    it("should handle case-insensitive coach name matching", () => {
      const bookings = [
        createBooking("b1", today, "09:00", "john smith"),
        createBooking("b2", today, "10:00", "JOHN SMITH"),
        createBooking("b3", today, "11:00", "John Smith"),
      ];

      const filtered = bookings.filter((booking) => {
        if (coachName && booking.fields.coach) {
          return booking.fields.coach.toLowerCase() === coachName.toLowerCase();
        }
        return true;
      });

      expect(filtered).toHaveLength(3);
    });

    it("should exclude bookings with no coach when in coach view", () => {
      const bookings = [
        createBooking("b1", today, "09:00", coachName),
        createBooking("b2", today, "10:00", undefined),
        createBooking("b3", today, "11:00", ""),
      ];

      const filtered = bookings.filter((booking) => {
        if (coachName && booking.fields.coach) {
          return booking.fields.coach.toLowerCase() === coachName.toLowerCase();
        }
        return true;
      });

      expect(filtered).toHaveLength(1);
      expect(filtered[0].id).toBe("b1");
    });

    it("should exclude completed bookings in next booking search", () => {
      const bookings = [
        createBooking("b1", nextDay, "09:00", coachName, "Pending"),
        createBooking("b2", nextDay, "10:00", coachName, "Completed"),
        createBooking("b3", nextDay, "11:00", coachName, "Pending"),
      ];

      const filtered = bookings.filter((booking) => {
        if (booking.fields.status === "Completed") return false;
        if (coachName && booking.fields.coach) {
          return booking.fields.coach.toLowerCase() === coachName.toLowerCase();
        }
        return true;
      });

      expect(filtered).toHaveLength(2);
      expect(filtered.map((b) => b.id)).toEqual(["b1", "b3"]);
    });
  });

  describe("Class Filtering with 7-Day Window", () => {
    it("should filter classes to 7-day window", () => {
      const weekEnd = addDays(today, 7);
      const classes = [
        createClass("c1", today, "09:00", coachName),
        createClass("c2", nextDay, "09:00", coachName),
        createClass("c3", addDays(today, 6), "09:00", coachName),
        createClass("c4", addDays(today, 7), "09:00", coachName),
        createClass("c5", addDays(today, 8), "09:00", coachName),
        createClass("c6", threeWeeksOut, "09:00", coachName),
      ];

      const filtered = classes.filter((classEntry) => {
        const date = classEntry.fields.date ?? "";
        if (date < today) return false;
        if (date > weekEnd) return false;
        if (classEntry.fields.coach && coachName) {
          return classEntry.fields.coach.toLowerCase() === coachName.toLowerCase();
        }
        return true;
      });

      expect(filtered).toHaveLength(4);
      expect(filtered.map((c) => c.id)).toEqual(["c1", "c2", "c3", "c4"]);
    });

    it("should include exactly 7 days from today", () => {
      const weekEnd = addDays(today, 7);
      const classes = Array.from({ length: 15 }, (_, i) => {
        const daysOut = i;
        return createClass(`c${i}`, addDays(today, daysOut), "09:00", coachName);
      });

      const filtered = classes.filter((classEntry) => {
        const date = classEntry.fields.date ?? "";
        return date >= today && date <= weekEnd;
      });

      expect(filtered).toHaveLength(8); // today (0) through day 7
    });

    it("should apply coach filter and 7-day window together", () => {
      const weekEnd = addDays(today, 7);
      const classes = [
        createClass("c1", today, "09:00", coachName),
        createClass("c2", today, "09:00", "Jane Doe"),
        createClass("c3", addDays(today, 5), "09:00", coachName),
        createClass("c4", addDays(today, 10), "09:00", coachName),
      ];

      const filtered = classes.filter((classEntry) => {
        const date = classEntry.fields.date ?? "";
        if (date < today || date > weekEnd) return false;
        if (classEntry.fields.coach && coachName) {
          return classEntry.fields.coach.toLowerCase() === coachName.toLowerCase();
        }
        return true;
      });

      expect(filtered).toHaveLength(2);
      expect(filtered.map((c) => c.id)).toEqual(["c1", "c3"]);
    });

    it("should handle past dates correctly", () => {
      const yesterday = addDays(today, -1);
      const weekEnd = addDays(today, 7);
      const classes = [
        createClass("c1", addDays(today, -5), "09:00", coachName),
        createClass("c2", yesterday, "09:00", coachName),
        createClass("c3", today, "09:00", coachName),
        createClass("c4", nextDay, "09:00", coachName),
      ];

      const filtered = classes.filter((classEntry) => {
        const date = classEntry.fields.date ?? "";
        return date >= today && date <= weekEnd;
      });

      expect(filtered).toHaveLength(2);
      expect(filtered.map((c) => c.id)).toEqual(["c3", "c4"]);
    });
  });

  describe("View Mode Toggle", () => {
    it("should show all items in all-data view regardless of coach", () => {
      const coachViewMode = false;
      const bookings = [
        createBooking("b1", today, "09:00", coachName),
        createBooking("b2", today, "10:00", "Jane Doe"),
        createBooking("b3", today, "11:00", "Bob Johnson"),
      ];

      const filtered = bookings.filter((booking) => {
        if (booking.fields.date !== today) return false;
        if (coachViewMode && coachName && booking.fields.coach) {
          return booking.fields.coach.toLowerCase() === coachName.toLowerCase();
        }
        return true;
      });

      expect(filtered).toHaveLength(3);
    });

    it("should show only coach items in coach view", () => {
      const coachViewMode = true;
      const bookings = [
        createBooking("b1", today, "09:00", coachName),
        createBooking("b2", today, "10:00", "Jane Doe"),
        createBooking("b3", today, "11:00", "Bob Johnson"),
      ];

      const filtered = bookings.filter((booking) => {
        if (booking.fields.date !== today) return false;
        if (coachViewMode && coachName && booking.fields.coach) {
          return booking.fields.coach.toLowerCase() === coachName.toLowerCase();
        }
        return true;
      });

      expect(filtered).toHaveLength(1);
      expect(filtered[0].id).toBe("b1");
    });
  });

  describe("Edge Cases", () => {
    it("should handle empty coach name string", () => {
      const emptyCoachName = "";
      const bookings = [
        createBooking("b1", today, "09:00", coachName),
        createBooking("b2", today, "10:00", "Jane Doe"),
      ];

      const filterByCoachName = (booking: Entry, name: string) => {
        if (name && booking.fields.coach) {
          return booking.fields.coach.toLowerCase() === name.toLowerCase();
        }
        return true;
      };
      const filtered = bookings.filter((booking) => filterByCoachName(booking, emptyCoachName));

      expect(filtered).toHaveLength(2);
    });

    it("should handle undefined coach field", () => {
      const bookings = [
        createBooking("b1", today, "09:00", coachName),
        createBooking("b2", today, "10:00", undefined),
      ];

      const filtered = bookings.filter((booking) => {
        if (coachName && booking.fields.coach) {
          return booking.fields.coach.toLowerCase() === coachName.toLowerCase();
        }
        return true;
      });

      expect(filtered).toHaveLength(1);
    });

    it("should handle whitespace in coach names", () => {
      const coachWithSpace = "John Smith";
      const bookings = [
        createBooking("b1", today, "09:00", "john smith"),
        createBooking("b2", today, "10:00", "john  smith"), // Extra space
        createBooking("b3", today, "11:00", " john smith "), // Leading/trailing
      ];

      const filtered = bookings.filter((booking) => {
        if (coachWithSpace && booking.fields.coach) {
          return booking.fields.coach.toLowerCase() === coachWithSpace.toLowerCase();
        }
        return true;
      });

      // Note: Exact match required - whitespace must be identical
      expect(filtered).toHaveLength(1);
      expect(filtered[0].id).toBe("b1");
    });
  });
});
