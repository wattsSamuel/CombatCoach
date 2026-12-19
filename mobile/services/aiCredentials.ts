import * as SecureStore from "expo-secure-store";

const OPENAI_KEY = "combat-coach-user-openai-key";

export async function readUserAiApiKey() {
  return (await SecureStore.getItemAsync(OPENAI_KEY)) ?? "";
}

export async function saveUserAiApiKey(value: string) {
  const key = value.trim();
  if (!key) throw new Error("Enter an OpenAI API key.");
  if (!key.startsWith("sk-")) {
    throw new Error("OpenAI API keys begin with sk-.");
  }
  await SecureStore.setItemAsync(OPENAI_KEY, key);
}

export async function clearUserAiApiKey() {
  await SecureStore.deleteItemAsync(OPENAI_KEY);
}
