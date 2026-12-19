import * as SecureStore from "expo-secure-store";
import { clearUserAiApiKey, readUserAiApiKey, saveUserAiApiKey } from "../../services/aiCredentials";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

beforeEach(() => jest.clearAllMocks());

it("stores only valid user API keys in secure storage", async () => {
  await saveUserAiApiKey(" sk-test-user-key ");
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
    "combat-coach-user-openai-key",
    "sk-test-user-key"
  );
});

it("rejects placeholders and supports removal", async () => {
  await expect(saveUserAiApiKey("not-a-key")).rejects.toThrow("begin with sk-");
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue("sk-existing");
  await expect(readUserAiApiKey()).resolves.toBe("sk-existing");
  await clearUserAiApiKey();
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith("combat-coach-user-openai-key");
});
