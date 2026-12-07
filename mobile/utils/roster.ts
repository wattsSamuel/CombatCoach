export function addId(ids: string[], id: string) {
  return [...ids.filter((existing) => existing !== id), id];
}

export function removeId(ids: string[], id: string) {
  return ids.filter((existing) => existing !== id);
}

// Moves a student from the waitlist onto the roster.
export function promoteFromWaitlist(roster: string[], waitlist: string[], id: string) {
  return { roster: addId(roster, id), waitlist: removeId(waitlist, id) };
}

export function parseCapacity(value: string | undefined) {
  if (!value?.trim()) return undefined;
  const capacity = Number(value);
  return Number.isInteger(capacity) && capacity > 0 ? capacity : undefined;
}

export function isRosterFull(rosterSize: number, capacityText: string | undefined) {
  const capacity = parseCapacity(capacityText);
  return capacity !== undefined && rosterSize >= capacity;
}
