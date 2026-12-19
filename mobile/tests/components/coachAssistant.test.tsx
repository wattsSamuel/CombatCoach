import { coachAssistant } from "../../services/coachAssistant";
import { getCloudClient } from "../../services/supabase";

jest.mock("../../repositories/records", () => ({
  list: jest.fn().mockResolvedValue([{
    id: "timer-defaults",
    fields: { aiAssistEnabled: "true" },
  }]),
}));
jest.mock("../../services/aiCredentials", () => ({
  readUserAiApiKey: jest.fn().mockResolvedValue("sk-user-key"),
}));
jest.mock("../../services/supabase", () => ({
  getCloudClient: jest.fn(),
}));

it("returns the useful non-2xx Edge Function message", async () => {
  jest.mocked(getCloudClient).mockResolvedValue({
    auth: {
      getSession: jest.fn().mockResolvedValue({
        data: { session: { access_token: "session" } },
        error: null,
      }),
    },
  } as never);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = jest.fn().mockResolvedValue(new Response(JSON.stringify({
    error: "OpenAI rate or billing limit reached. Check your OpenAI usage and billing.",
  }), { status: 429 }));

  try {
    await expect(coachAssistant({
      type: "combo",
      style: "Boxing",
      length: 5,
      avoidRepeats: true,
      availableTechniques: ["Jab", "Cross"],
    })).rejects.toThrow("OpenAI rate or billing limit reached");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
