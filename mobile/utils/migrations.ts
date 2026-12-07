import { normaliseDateKey } from './dates';

// Bump when a stored field changes shape, and add a step to `migrateFields`.
export const DATA_VERSION = 2;

type Fields = Record<string, string>;

// v1 -> v2: classes used `time` before `startTime`; journal/history stored ISO timestamps as dates;
// PT credits must be whole numbers.
function toVersion2(kind: string, fields: Fields): Fields {
  const next = { ...fields };
  if (kind === 'classes' && !next.startTime && next.time) {
    next.startTime = next.time;
    delete next.time;
  }
  if ((kind === 'journal' || kind === 'history') && next.date) {
    const normalised = normaliseDateKey(next.date);
    if (normalised) next.date = normalised;
  }
  if (kind === 'students' && next.ptCredits !== undefined) {
    const credits = Number(next.ptCredits);
    if (!Number.isInteger(credits) || credits < 1) delete next.ptCredits;
  }
  return next;
}

export function migrateFields(kind: string, fields: Fields, fromVersion: number): Fields {
  let current = fields;
  if (fromVersion < 2) current = toVersion2(kind, current);
  return current;
}

export function fieldsChanged(before: Fields, after: Fields) {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys].some((key) => before[key] !== after[key]);
}
