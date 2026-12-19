import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { createSyncClient, getCloudClient, getCloudProjectUrl } from "./supabase";
import { Fields } from "../repositories/records";
import { availabilityForDay } from "../utils/schedulingPolicies";
import { findBookingClassConflict } from "../utils/bookingSchedule";
import { validateSupabasePublicConfig } from "./supabaseConfig";

export type PublicSlot = { id: string; coach: string; starts_at: string; ends_at: string };

let publicClient: SupabaseClient | undefined;
function getPublicClient() {
  if (!process.env.EXPO_PUBLIC_SUPABASE_URL || !process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    throw new Error("Public booking is not configured. Contact your coach.");
  }
  const config = validateSupabasePublicConfig();
  publicClient ??= createClient(
    config.url,
    config.key,
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
  );
  return publicClient;
}

export async function rotatePublicBookingLink(displayName: string) {
  const client = await getCloudClient();
  const response = await client.rpc("rotate_public_booking_link", { p_display_name: displayName });
  if (response.error) throw response.error;
  return response.data as string;
}

export async function publishPublicSlots(slots: { startsAt: string; endsAt: string }[]) {
  const client = await getCloudClient();
  const response = await client.rpc("publish_public_booking_slots", { p_slots: slots });
  if (response.error) throw response.error;
  return Number(response.data);
}

export async function listPublicSlots(token: string) {
  const response = await getPublicClient().rpc("list_public_booking_slots", { p_token: token });
  if (response.error) throw response.error;
  return response.data as PublicSlot[];
}

export async function requestPublicSlot(
  token: string,
  slotId: string,
  clientName: string,
  contact: string,
  notes: string
) {
  const response = await getPublicClient().rpc("request_public_booking", {
    p_token: token,
    p_slot_id: slotId,
    p_client_name: clientName,
    p_contact: contact,
    p_notes: notes,
  });
  if (response.error) throw response.error;
  return response.data as string;
}

export async function publicBookingRequests() {
  if (!process.env.EXPO_PUBLIC_SUPABASE_URL || !process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    return [];
  }
  const client = await getCloudClient();
  const session = await client.auth.getSession();
  if (session.error) throw session.error;
  if (!session.data.session) return [];
  const authenticated = createSyncClient(session.data.session.access_token);
  const response = await authenticated
    .from("coach_public_requests")
    .select("*,slot:coach_public_slots(starts_at,ends_at)")
    .eq("status", "pending");
  if (response.error) throw response.error;
  return response.data;
}

export async function reviewPublicBookingRequest(id: string, status: "accepted" | "declined") {
  const client = await getCloudClient();
  const response = await client.rpc("review_public_booking_request", {
    p_request_id: id,
    p_status: status,
  });
  if (response.error) throw response.error;
}

export function buildPublicSlots(
  settings: Fields,
  bookings: { id: string; fields: Fields }[],
  classes: { id: string; fields: Fields }[],
  now = new Date(),
  explicitAvailability: { id: string; fields: Fields }[] = []
) {
  const duration = Math.max(15, Number(settings.publicBookingDurationMinutes) || 60);
  const increment = Math.max(15, Number(settings.publicBookingIncrementMinutes) || 30);
  const days = Math.min(60, Math.max(1, Number(settings.publicBookingWindowDays) || 30));
  const minimumNoticeHours = Math.max(0, Number(settings.minimumBookingNoticeHours) || 0);
  const slots: { startsAt: string; endsAt: string }[] = [];
  const endDate = new Date(now);
  endDate.setDate(endDate.getDate() + days);
  for (const day = new Date(now.getFullYear(), now.getMonth(), now.getDate()); day < endDate; day.setDate(day.getDate() + 1)) {
    const dateKey = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
    const explicitWindows = explicitAvailability
      .filter(window => window.fields.date === dateKey && window.fields.status !== "Cancelled")
      .map(window => ({
        start: window.fields.startTime ?? "",
        end: window.fields.endTime ?? "",
      }))
      .filter(window => /^\d{2}:\d{2}$/.test(window.start) && /^\d{2}:\d{2}$/.test(window.end));
    const availability = availabilityForDay(settings, day.getDay());
    const windows = explicitWindows.length > 0
      ? explicitWindows
      : availability.enabled ? [{ start: availability.start, end: availability.end }] : [];
    for (const window of windows) {
    const [startHour, startMinute] = window.start.split(":").map(Number);
    const [endHour, endMinute] = window.end.split(":").map(Number);
    for (
      let minute = startHour * 60 + startMinute;
      minute + duration <= endHour * 60 + endMinute;
      minute += increment
    ) {
      const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(minute / 60), minute % 60);
      if (start.getTime() < now.getTime() + minimumNoticeHours * 3_600_000) continue;
      const end = new Date(start.getTime() + duration * 60_000);
      const candidate = {
        id: "public-slot",
        fields: {
          date: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`,
          time: `${String(start.getHours()).padStart(2, "0")}:${String(start.getMinutes()).padStart(2, "0")}`,
          duration: String(duration),
        },
      };
      if (Boolean(findBookingClassConflict(classes, [candidate]))) continue;
      const bookedPt = bookings.some(booking => {
        const sameDate = booking.fields.date === candidate.fields.date;
        if (!sameDate) return false;
        const existingStart = Number(booking.fields.time?.slice(0, 2) || 0) * 60 + Number(booking.fields.time?.slice(3, 5) || 0);
        const existingEnd = existingStart + Number(booking.fields.duration || 60);
        const slotStart = start.getHours() * 60 + start.getMinutes();
        return slotStart < existingEnd && existingStart < slotStart + duration
          && !["Completed", "Cancelled"].includes(booking.fields.status ?? "");
      });
      if (bookedPt) continue;
      slots.push({ startsAt: start.toISOString(), endsAt: end.toISOString() });
    }
    }
  }
  return slots;
}
