type NotificationData = Record<string, unknown>;

export function notificationRoute(data: NotificationData) {
  if (data.timerId === "active-round-timer") {
    return "/timer" as const;
  }
  if (typeof data.bookingId === "string" && data.bookingId.trim()) {
    return {
      pathname: "/bookings" as const,
      params: { id: data.bookingId },
    };
  }
  if (typeof data.classId === "string" && data.classId.trim()) {
    return {
      pathname: "/classes" as const,
      params: { id: data.classId },
    };
  }
  return "/" as const;
}
