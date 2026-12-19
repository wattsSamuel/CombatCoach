#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${EXPO_PUBLIC_SUPABASE_URL:-}" ]]; then
  echo "::error::Missing GitHub Actions secret EXPO_PUBLIC_SUPABASE_URL"
  exit 1
fi
if [[ -z "${EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY:-}" ]]; then
  echo "::error::Missing GitHub Actions secret EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY"
  exit 1
fi
case "$EXPO_PUBLIC_SUPABASE_URL" in
  https://*.supabase.co) ;;
  *) echo "::error::EXPO_PUBLIC_SUPABASE_URL must be the HTTPS project API URL ending in .supabase.co"; exit 1 ;;
esac
if [[ "$EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY" == sb_secret_* ]]; then
  echo "::error::EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY contains a private secret key"
  exit 1
fi

status="$(
  curl --silent --show-error --output /dev/null --write-out '%{http_code}' \
    --max-time 20 \
    -H "apikey: $EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY" \
    "$EXPO_PUBLIC_SUPABASE_URL/auth/v1/settings"
)"
if [[ "$status" != "200" ]]; then
  echo "::error::Supabase rejected the configured client API key (HTTP $status). Replace the secret with Project Settings > API Keys > Publishable key, then rebuild."
  exit 1
fi
echo "Supabase public configuration validated."
