import { coachAssistant } from "../../services/coachAssistant";
import { list } from "../../repositories/records";
import { getCloudClient } from "../../services/supabase";

jest.mock("../../repositories/records", () => ({
  list: jest.fn().mockResolvedValue([{
    id: "timer-defaults",
    fields: { aiAssistEnabled: "true" },
  }]),
}));
jest.mock("../../services/supabase", () => ({
  getCloudClient: jest.fn(),
}));

it("blocks AI requests until testing access is enabled", async () => {
  jest.mocked(list).mockResolvedValueOnce([{
    id: "timer-defaults",
    createdAt: "",
    fields: { aiAssistEnabled: "false" },
  }]);

  await expect(coachAssistant({
    type: "combo",
    style: "Boxing",
    length: 3,
    avoidRepeats: true,
    availableTechniques: ["Jab", "Cross"],
  })).rejects.toThrow("AI testing preview is locked");
  expect(getCloudClient).not.toHaveBeenCalled();
});

it("returns the useful non-2xx Edge Function message", async () => {
  const originalUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  process.env.EXPO_PUBLIC_SUPABASE_URL = "https://project-ref.supabase.co";
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test-key";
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
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "https://project-ref.supabase.co/functions/v1/coach-assistant",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          type: "combo",
          style: "Boxing",
          length: 5,
          avoidRepeats: true,
          availableTechniques: ["Jab", "Cross"],
        }),
      })
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    else process.env.EXPO_PUBLIC_SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = originalKey;
  }
});
