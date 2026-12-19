import { validateSupabasePublicConfig } from "../../services/supabaseConfig";

it("accepts a Supabase publishable key", () => {
  expect(validateSupabasePublicConfig(
    "https://project-ref.supabase.co",
    "sb_publishable_test-key"
  )).toEqual({
    url: "https://project-ref.supabase.co",
    key: "sb_publishable_test-key",
  });
});

it("rejects private Supabase secret keys before a build is shipped", () => {
  expect(() => validateSupabasePublicConfig(
    "https://project-ref.supabase.co",
    "sb_secret_test-key"
  )).toThrow("private Supabase secret key");
});

it("reports missing encrypted build secrets clearly", () => {
  expect(() => validateSupabasePublicConfig(
    "",
    ""
  )).toThrow("repository-encrypted build secrets");
});
