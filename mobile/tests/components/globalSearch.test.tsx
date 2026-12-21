import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import SearchScreen from "../../app/search";
import { getCombos } from "../../repositories/comboRepository";
import { list } from "../../repositories/records";

jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    router: { push: jest.fn() },
    useFocusEffect: (callback: () => void) => useEffect(callback, [callback]),
  };
});
jest.mock("../../contexts/ThemeContext", () => ({
  useAppTheme: () => ({ colors: jest.requireActual("../../constants/colours").palettes.dark }),
}));
jest.mock("../../repositories/comboRepository", () => ({
  getCombos: jest.fn(),
}));
jest.mock("../../repositories/records", () => ({
  list: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getCombos).mockResolvedValue([{
    id: "combo-1",
    name: "Boxing Flow",
    techniques: ["Jab", "Cross"],
    notes: "",
    difficulty: "Mixed",
    style: "Boxing",
    favourite: 0,
    createdAt: "2026-01-01",
  }]);
  jest.mocked(list).mockImplementation(async kind =>
    kind === "students"
      ? [{
          id: "student-1",
          createdAt: "2026-01-02",
          fields: { name: "Alex Boxing", goal: "Find flow" },
        }]
      : []
  );
});

it("ranks exact titles first and filters grouped results", async () => {
  await render(<SearchScreen />);
  await fireEvent.changeText(
    screen.getByLabelText("Search students, combinations, drills and sessions"),
    "Boxing Flow"
  );

  const results = await screen.findAllByRole("button", { name: /Boxing Flow|Alex Boxing/ });
  expect(results[0]).toHaveAccessibleName("Boxing Flow, Jab – Cross");

  await fireEvent.press(screen.getByRole("button", { name: "Students" }));
  expect(screen.queryByText("Boxing Flow")).toBeNull();
  expect(screen.queryByText("Alex Boxing")).toBeNull();
});

it("clears the query and opens record deep links", async () => {
  await render(<SearchScreen />);
  await fireEvent.changeText(
    screen.getByLabelText("Search students, combinations, drills and sessions"),
    "Alex"
  );
  const result = await screen.findByRole("button", {
    name: "Alex Boxing, ",
  });
  await fireEvent.press(result);
  expect(router.push).toHaveBeenCalledWith({
    pathname: "/students",
    params: { id: "student-1" },
  });

  await fireEvent.press(screen.getByRole("button", { name: "Clear search" }));
  expect(screen.getByLabelText("Search students, combinations, drills and sessions")).toHaveProp("value", "");
});
