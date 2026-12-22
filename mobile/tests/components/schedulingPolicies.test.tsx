import {
  applyCancellationPolicy,
  availabilityForDay,
  validateAvailability,
} from "../../utils/schedulingPolicies";

jest.mock("../../repositories/records", () => ({
  list: jest.fn(),
}));

describe("coach scheduling policies", () => {
  it("enforces configured availability and minimum notice", () => {
    const now = new Date(2025, 0, 5, 8, 0).getTime();
    const settings = {
      coachAvailabilityEnabled: "true",
      availability0Enabled: "false",
      minimumBookingNoticeHours: "2",
    };
    expect(availabilityForDay(settings, 0).enabled).toBe(false);
    expect(validateAvailability("2025-01-05", "09:00", "10:00", settings, now))
      .toContain("at least 2 hours");
    expect(validateAvailability("2025-01-06", "16:30", "17:30", settings, now))
      .toContain("within 09:00–17:00");
  });

  it("uses explicit PT availability as an override for a specific date", () => {
    const settings = {
      coachAvailabilityEnabled: "true",
      availability1Enabled: "false",
      availability1Start: "09:00",
      availability1End: "17:00",
    };
    const explicit = [{
      fields: {
        date: "2025-01-06",
        startTime: "12:00",
        endTime: "14:00",
      },
    }];
    expect(validateAvailability("2025-01-06", "12:30", "13:30", settings, 0, explicit))
      .toBe("");
    expect(validateAvailability("2025-01-06", "09:00", "10:00", settings, 0, explicit))
      .toContain("PT availability for 2025-01-06");
  });

  it("charges late cancellation fees and restores on-time package credits", () => {
    const now = new Date(2025, 0, 10, 9, 0).getTime();
    const settings = {
      cancellationNoticeHours: "24",
      lateCancellationFee: "20",
      restoreCreditOnTimeCancellation: "true",
    };
    const late = applyCancellationPolicy(
      { fields: { date: "2025-01-10", time: "18:00" } },
      settings,
      now
    );
    expect(late).toMatchObject({
      cancellationIsLate: "true",
      cancellationFee: "20",
      packageCreditRestored: "false",
    });

    const onTime = applyCancellationPolicy(
      { fields: { date: "2025-01-12", time: "10:00" } },
      settings,
      now
    );
    expect(onTime).toMatchObject({
      cancellationIsLate: "false",
      cancellationFee: "",
      packageCreditRestored: "true",
    });
  });
});
