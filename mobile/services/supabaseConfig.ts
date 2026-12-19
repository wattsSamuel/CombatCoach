type SupabasePublicConfig = {
  url: string;
  key: string;
};

function jwtRole(key: string) {
  const parts = key.split(".");
  if (parts.length !== 3) return undefined;
  try {
    const encoded = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const decoded = JSON.parse(
      typeof atob === "function"
        ? atob(encoded)
        : decodeURIComponent(encoded)
    ) as { role?: unknown };
    return typeof decoded.role === "string" ? decoded.role : undefined;
  } catch {
    return undefined;
  }
}

export function validateSupabasePublicConfig(
  urlValue = process.env.EXPO_PUBLIC_SUPABASE_URL,
  keyValue = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
): SupabasePublicConfig {
  const url = urlValue?.trim();
  const key = keyValue?.trim();
  if (!url || !key) {
    throw new Error(
      "Cloud sync is not configured in this build. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY as repository-encrypted build secrets, then rebuild."
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("The configured Supabase URL is invalid. Rebuild with the project URL from Supabase Project Settings.");
  }
  if (
    parsed.protocol !== "https:" ||
    !parsed.hostname.endsWith(".supabase.co") ||
    !/^https:\/\/[^/]+\.supabase\.co\/?$/.test(url)
  ) {
    throw new Error("The configured Supabase URL is not a Supabase project API URL.");
  }
  if (key.startsWith("sb_secret_")) {
    throw new Error(
      "A private Supabase secret key was configured for the mobile app. Replace it with the project's publishable key and rebuild."
    );
  }
  const role = jwtRole(key);
  if (role === "service_role") {
    throw new Error(
      "The Supabase service-role key was configured for the mobile app. Replace it with the project's anon or publishable key and rebuild."
    );
  }
  if (!key.startsWith("sb_publishable_") && role !== "anon") {
    throw new Error(
      "The Supabase API key is invalid for a client build. Use the project's publishable key or legacy anon key, not a secret/service-role key."
    );
  }
  return { url: url.replace(/\/$/, ""), key };
}

export function supabaseConfigSummary() {
  const { url, key } = validateSupabasePublicConfig();
  return {
    projectRef: new URL(url).hostname.replace(/\.supabase\.co$/, ""),
    keyType: key.startsWith("sb_publishable_")
      ? "publishable"
      : jwtRole(key) === "anon"
        ? "legacy anon"
        : "unrecognised",
  };
}

export async function testSupabasePublicConnection() {
  const { url, key } = validateSupabasePublicConfig();
  const response = await fetch(`${url}/auth/v1/settings`, {
    headers: { apikey: key },
  });
  if (response.status === 401 || response.status === 403) {
    throw new Error(
      "Supabase rejected this build's client key. The installed app was built with the wrong publishable/anon key for its project URL."
    );
  }
  if (!response.ok) {
    throw new Error(`Supabase configuration check failed with HTTP ${response.status}.`);
  }
  return supabaseConfigSummary();
}
