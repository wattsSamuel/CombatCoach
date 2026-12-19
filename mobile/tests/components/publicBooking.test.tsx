import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Platform } from "react-native";

import BookingRequest from "../../app/booking-request";
import { listPublicSlots, requestPublicSlot } from "../../services/publicBooking";

jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: () => ({ token: "public-token" }),
}));
jest.mock("../../contexts/ThemeContext", () => ({
  useAppTheme: () => ({ colors: jest.requireActual("../../constants/colours").palettes.dark }),
}));
jest.mock("../../services/publicBooking", () => ({
  listPublicSlots: jest.fn(),
  requestPublicSlot: jest.fn(),
}));
jest.mock("../../utils/haptics", () => ({ hapticSelection: jest.fn() }));

const slots = [
  {
    id: "slot-1",
    coach: "Taylor",
    starts_at: "2030-01-07T09:00:00.000Z",
    ends_at: "2030-01-07T10:00:00.000Z",
  },
];
const originalPlatformDescriptor = Object.getOwnPropertyDescriptor(Platform, "OS");

beforeEach(() => {
  jest.clearAllMocks();
  Object.defineProperty(Platform, "OS", { value: "web", configurable: true });
  jest.mocked(listPublicSlots).mockResolvedValue(slots);
  jest.mocked(requestPublicSlot).mockResolvedValue("request-1");
});

afterEach(() => {
  if (originalPlatformDescriptor) {
    Object.defineProperty(Platform, "OS", originalPlatformDescriptor);
  }
});

it("loads public slots and submits a consented request", async () => {
  await render(<BookingRequest />);

  await waitFor(() => expect(listPublicSlots).toHaveBeenCalledWith("public-token"));
  const timeButton = await screen.findByRole("button", {
    name: /60 minutes/,
  });
  await fireEvent.press(timeButton);
  await fireEvent.changeText(screen.getByLabelText("Your name"), "Alex");
  await fireEvent.changeText(screen.getByLabelText("Email or mobile number"), "alex@example.com");
  await fireEvent.press(screen.getByRole("checkbox"));
  await fireEvent.press(screen.getByText("Send booking request"));

  await waitFor(() => expect(requestPublicSlot).toHaveBeenCalledWith(
    "public-token",
    "slot-1",
    "Alex",
    "alex@example.com",
    ""
  ));
  expect(screen.getByText("Request sent")).toBeTruthy();
});
