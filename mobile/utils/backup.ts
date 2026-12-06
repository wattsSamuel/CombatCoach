import { Combo } from '../repositories/comboRepository';
import { Entry, Fields, Kind } from '../repositories/records';
import { createSchedule } from './timer';
import { weeklyDates } from './bookingSchedule';

const kinds: Kind[] = [
  'students',
  'coaches',
  'classes',
  'journal',
  'history',
  'settings',
  'bookings',
  'timer-presets',
];

export type ParsedBackup = {
  combos: Combo[];
  records: Array<{ kind: Kind; entry: Entry }>;
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseFields(value: unknown): Fields | undefined {
  if (!isObject(value)) return undefined;
  const fields: Fields = {};
  for (const [key, field] of Object.entries(value)) {
    if (typeof field !== 'string') return undefined;
    fields[key] = field;
  }
  return fields;
}

export function parseBackup(contents: string): ParsedBackup {
  let value: unknown;
  try {
    value = JSON.parse(contents);
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }

  if (!isObject(value) || value.version !== 1 || !Array.isArray(value.combos) || !isObject(value.records)) {
    throw new Error('This file is not a supported Coach Tracker backup.');
  }

  const combos: Combo[] = value.combos.map((item, index) => {
    if (
      !isObject(item) ||
      typeof item.id !== 'string' ||
      typeof item.name !== 'string' ||
      !Array.isArray(item.techniques) ||
      !item.techniques.every(technique => typeof technique === 'string') ||
      typeof item.createdAt !== 'string'
    ) {
      throw new Error(`Combo ${index + 1} in the backup is invalid.`);
    }

    return {
      id: item.id,
      name: item.name,
      techniques: item.techniques,
      notes: typeof item.notes === 'string' ? item.notes : '',
      difficulty: typeof item.difficulty === 'string' ? item.difficulty : '',
      style: typeof item.style === 'string' ? item.style : 'All styles',
      favourite: item.favourite === 1 ? 1 : 0,
      createdAt: item.createdAt,
    };
  });

  const knownKinds = new Set<string>(kinds);
  for (const kind of Object.keys(value.records)) {
    if (!knownKinds.has(kind)) {
      throw new Error(`Backup contains unsupported record type "${kind}".`);
    }
  }

  const records: ParsedBackup['records'] = [];
  for (const kind of kinds) {
    const items = value.records[kind];
    if (items === undefined) continue;
    if (!Array.isArray(items)) {
      throw new Error(`The "${kind}" section in the backup is invalid.`);
    }

    items.forEach((item, index) => {
      if (!isObject(item) || typeof item.id !== 'string' || typeof item.createdAt !== 'string') {
        throw new Error(`Record ${index + 1} in "${kind}" is invalid.`);
      }

      const fields = parseFields(item.fields);
      if (!fields) {
        throw new Error(`Record ${index + 1} in "${kind}" has invalid fields.`);
      }
      if (kind === 'bookings') {
        if (
          !fields.client?.trim() ||
          !fields.time ||
          !fields.duration ||
          !fields.date ||
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(fields.time) ||
          !Number.isInteger(Number(fields.duration)) ||
          Number(fields.duration) < 1
        ) {
          throw new Error(`Booking ${index + 1} in the backup is invalid.`);
        }
        weeklyDates(fields.date, 1);
        delete fields.notificationId;
      }
      if (kind === 'timer-presets') {
        if (!fields.name?.trim()) {
          throw new Error(`Timer preset ${index + 1} in the backup needs a name.`);
        }
        createSchedule(fields.rounds ?? '', fields.work ?? '', fields.rest ?? '');
      }

      records.push({
        kind,
        entry: { id: item.id, createdAt: item.createdAt, fields },
      });
    });
  }

  return { combos, records };
}
