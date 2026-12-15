const React = require("react");
const { Button, Text } = require("react-native");
const testing = require("@testing-library/react-native");
const { act, fireEvent, render, waitFor } = testing;

let mockListener;
let mockOwner;
let mockApi;
const mockSession = { user: { id: "coach-one", email: "coach@example.test" }, access_token: "test-token" };
const mockExchange = jest.fn();
const mockGetUser = jest.fn();
const mockGetSession = jest.fn();
const mockBind = jest.fn();
const mockEngineSync = jest.fn();
const mockFixedClient = jest.fn();
const mockFeedback = jest.fn();
const mockClient = {
  auth: {
    onAuthStateChange: callback => {
      mockListener = callback;
      return { data: { subscription: { unsubscribe: jest.fn() } } };
    },
    exchangeCodeForSession: (...args) => mockExchange(...args),
    signInWithOtp: jest.fn().mockResolvedValue({ error: null }),
    getUser: (...args) => mockGetUser(...args),
    getSession: (...args) => mockGetSession(...args),
    signOut: jest.fn().mockResolvedValue({ error: null }),
  },
};

jest.mock("expo-linking", () => ({ useLinkingURL: () => null, parse: jest.fn() }));
jest.mock("expo-router", () => ({ usePathname: () => "/settings" }));
jest.mock("../../services/supabase", () => ({
  getCloudClient: async () => mockClient,
  createSyncClient: (...args) => mockFixedClient(...args),
  getCloudProjectUrl: () => "https://project.example",
  cloudRedirect: "com.example://auth/callback",
}));
jest.mock("../../services/supabaseSync", () => ({ supabaseSyncStore: () => ({}) }));
jest.mock("../../repositories/cloudSyncRepository", () => ({
  cloudOwner: async () => mockOwner,
  bindCloudOwner: (...args) => mockBind(...args),
  cloudSyncRepository: {},
}));
jest.mock("../../utils/cloudSyncEngine", () => ({
  CloudSyncEngine: class {
    sync() { return mockEngineSync(); }
    resolve() { return Promise.resolve(); }
  },
}));
jest.mock("../../utils/cloudSyncReminders", () => ({ rebuildCloudReminders: async () => undefined }));
jest.mock("../../utils/dailySummary", () => ({ syncDailySummaries: async () => undefined }));
jest.mock("../../contexts/FeedbackContext", () => ({ useFeedback: () => mockFeedback }));
jest.mock("../../contexts/TimerContext", () => ({ useTimer: () => ({ running: false }) }));

const { CloudSyncProvider } = require("../../contexts/CloudSyncContext");
const { useCloudSync } = require("../../contexts/cloudSyncState");

function TestView() {
  const cloud = useCloudSync();
  mockApi = cloud;
  const [failure, setFailure] = React.useState("");
  const run = action => () => { void action().catch(error => setFailure(String(error))); };
  return React.createElement(React.Fragment, null,
    React.createElement(Text, { testID: "state" }, `${cloud.email ?? "signed out"}:${cloud.connected}`),
    React.createElement(Text, { testID: "failure" }, failure),
    React.createElement(Button, { title: "Complete", onPress: run(() => cloud.completeLink("test-code")) }),
    React.createElement(Button, { title: "Connect", onPress: run(cloud.connect) }),
    React.createElement(Button, { title: "Wipe lock", onPress: run(cloud.prepareForWipe) }),
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockOwner = undefined;
  mockExchange.mockResolvedValue({ error: null });
  mockGetUser.mockResolvedValue({ data: { user: { id: "coach-one" } }, error: null });
  mockGetSession.mockResolvedValue({ data: { session: mockSession }, error: null });
  mockEngineSync.mockResolvedValue([]);
  mockFixedClient.mockReturnValue({});
  mockBind.mockImplementation(async (owner_id, project_url) => {
    mockOwner = { owner_id, project_url };
  });
});

it("exchanges a magic-link code only once", async () => {
  let release;
  mockExchange.mockReturnValue(new Promise(resolve => { release = resolve; }));
  await render(React.createElement(CloudSyncProvider, null, React.createElement(TestView)));
  await fireEvent.press(testing.screen.getByText("Complete"));
  await fireEvent.press(testing.screen.getByText("Complete"));
  expect(mockExchange).toHaveBeenCalledTimes(1);
  await act(async () => { release({ error: null }); });
});

it("verifies the coach before linking and uses the verified session token for sync", async () => {
  await render(React.createElement(CloudSyncProvider, null, React.createElement(TestView)));
  await waitFor(() => expect(mockListener).toBeDefined());
  await act(async () => { mockListener("SIGNED_IN", mockSession); });
  await fireEvent.press(testing.screen.getByText("Connect"));
  await waitFor(() => expect(mockEngineSync).toHaveBeenCalledTimes(1));
  expect(mockGetUser).toHaveBeenCalledWith("test-token");
  expect(mockBind).toHaveBeenCalledWith("coach-one", "https://project.example");
  expect(mockFixedClient).toHaveBeenCalledWith("test-token");
  expect(testing.screen.getByTestId("state").props.children).toContain("true");
});

it("does not link or upload when the verified identity differs", async () => {
  mockGetUser.mockResolvedValue({ data: { user: { id: "someone-else" } }, error: null });
  await render(React.createElement(CloudSyncProvider, null, React.createElement(TestView)));
  await waitFor(() => expect(mockListener).toBeDefined());
  await act(async () => { mockListener("SIGNED_IN", mockSession); });
  await fireEvent.press(testing.screen.getByText("Connect"));
  await waitFor(() => expect(testing.screen.getByTestId("failure").props.children).toContain("could not be verified"));
  expect(mockBind).not.toHaveBeenCalled();
  expect(mockEngineSync).not.toHaveBeenCalled();
});

it("waits for in-flight sync before allowing a local wipe", async () => {
  mockOwner = { owner_id: "coach-one", project_url: "https://project.example" };
  let release;
  mockEngineSync.mockReturnValue(new Promise(resolve => { release = resolve; }));
  await render(React.createElement(CloudSyncProvider, null, React.createElement(TestView)));
  await waitFor(() => expect(mockListener).toBeDefined());
  await act(async () => { mockListener("SIGNED_IN", mockSession); });
  let sync;
  await act(() => { sync = mockApi.syncNow(); });
  await waitFor(() => expect(mockEngineSync).toHaveBeenCalled());
  let wipe;
  let finished = false;
  await act(() => { wipe = mockApi.prepareForWipe().then(() => { finished = true; }); });
  expect(finished).toBe(false);
  await expect(mockApi.connect()).rejects.toThrow("paused");
  await act(async () => {
    release([]);
    await sync;
    await wipe;
  });
  expect(finished).toBe(true);
  mockOwner = undefined;
  await act(async () => { await mockApi.finishWipe(); });
  expect(testing.screen.getByTestId("state").props.children).toContain("false");
});
