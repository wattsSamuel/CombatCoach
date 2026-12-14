import { Combo, CustomTechnique } from '../repositories/comboRepository';
import { Entry, Fields, Kind } from '../repositories/records';
import { combatStyles } from '../constants/techniques';
import { createSchedule } from './timer';
import { weeklyDates } from './bookingSchedule';
import { DATA_VERSION, migrateFields } from './migrations';
import { backupKinds as kinds } from './recordKinds';
import { isValidDateKey, isValidTime } from './dates';

export type ParsedBackup = {
  combos: Combo[];
  customTechniques: CustomTechnique[];
  records: { kind: Kind; entry: Entry }[];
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

  const version = isObject(value) ? value.version : undefined;
  if (
    !isObject(value) ||
    typeof version !== 'number' ||
    !Number.isInteger(version) ||
    version < 1 ||
    !Array.isArray(value.combos) ||
    !isObject(value.records)
  ) {
    throw new Error('This file is not a supported Coach Tracker backup.');
  }
  if (version > DATA_VERSION) {
    throw new Error('This backup was made by a newer version of the app. Update the app and try again.');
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
    if (!item.id.trim() || !item.name.trim() || item.techniques.length === 0 ||
        item.techniques.some(technique => !technique.trim())) {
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
      tags: Array.isArray(item.tags) && item.tags.every(tag => typeof tag === 'string')
        ? item.tags
        : [],
      stance: typeof item.stance === 'string' ? item.stance : 'Any',
      tempo: typeof item.tempo === 'string' ? item.tempo : 'Technical',
      equipment: typeof item.equipment === 'string' ? item.equipment : 'Any',
      confidence: typeof item.confidence === 'number' &&
        item.confidence >= 0 && item.confidence <= 5
        ? item.confidence
        : 0,
      useCount: typeof item.useCount === 'number' && item.useCount >= 0
        ? Math.floor(item.useCount)
        : 0,
      lastUsedAt: typeof item.lastUsedAt === 'string' ? item.lastUsedAt : undefined,
      createdAt: item.createdAt,
    };
  });
  const comboIds = new Set(combos.map(combo => combo.id));
  if (comboIds.size !== combos.length) {
    throw new Error('The backup contains duplicate combo IDs.');
  }

  const customTechniques: CustomTechnique[] = [];
  if (value.customTechniques !== undefined) {
    if (!Array.isArray(value.customTechniques)) {
      throw new Error('The custom techniques section in the backup is invalid.');
    }
    const techniqueIds = new Set(customTechniques.map(item => item.id));
    if (techniqueIds.size !== customTechniques.length) {
      throw new Error('The backup contains duplicate custom technique IDs.');
    }
    const validStyles = new Set<string>(combatStyles.filter(style => style !== 'All styles'));
    value.customTechniques.forEach((item, index) => {
      if (
        !isObject(item) ||
        typeof item.id !== 'string' ||
        typeof item.name !== 'string' ||
        !item.name.trim() ||
        typeof item.category !== 'string' ||
        !Array.isArray(item.styles) ||
        item.styles.length === 0 ||
        !item.styles.every(style => typeof style === 'string' && validStyles.has(style)) ||
        typeof item.createdAt !== 'string'
      ) {
        throw new Error(`Custom technique ${index + 1} in the backup is invalid.`);
      }
      customTechniques.push({
        id: item.id,
        name: item.name,
        category: item.category,
        styles: item.styles as CustomTechnique['styles'],
        createdAt: item.createdAt,
      });
    });
  }

  const knownKinds = new Set<string>(kinds);
  for (const kind of Object.keys(value.records)) {
    if (!knownKinds.has(kind)) {
      throw new Error(`Backup contains unsupported record type "${kind}".`);
    }
  }

  const records: ParsedBackup['records'] = [];
  const recordIds = new Set<string>();
  for (const kind of kinds) {
    const items = value.records[kind];
    if (items === undefined) continue;
    if (!Array.isArray(items)) {
      throw new Error(`The "${kind}" section in the backup is invalid.`);
    }

    items.forEach((item, index) => {
      if (
        !isObject(item) ||
        typeof item.id !== 'string' ||
        !item.id.trim() ||
        typeof item.createdAt !== 'string' ||
        !item.createdAt.trim()
      ) {
        throw new Error(`Record ${index + 1} in "${kind}" is invalid.`);
      }
      if (recordIds.has(item.id)) {
        throw new Error(`Record ID "${item.id}" appears more than once in the backup.`);
      }
      recordIds.add(item.id);

      const parsedFields = parseFields(item.fields);
      if (!parsedFields) {
        throw new Error(`Record ${index + 1} in "${kind}" has invalid fields.`);
      }
      const fields = migrateFields(kind, parsedFields, version);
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
      if (kind === 'classes') {
        delete fields.classNotificationId;
        if (
          !fields.name?.trim() ||
          (fields.date !== undefined && !isValidDateKey(fields.date)) ||
          !isValidTime(fields.startTime ?? fields.time ?? '') ||
          (fields.endTime !== undefined && !isValidTime(fields.endTime))
        ) {
          throw new Error(`Class ${index + 1} in the backup is invalid.`);
        }
        if (
          fields.endTime !== undefined &&
          fields.endTime <= (fields.startTime ?? fields.time ?? '')
        ) {
          throw new Error(`Class ${index + 1} has an invalid time range.`);
        }
        const reminderMinutes = Number(fields.classReminderMinutes ?? '60');
        if (
          fields.classReminderEnabled === 'true' &&
          ![15, 60, 1440].includes(reminderMinutes)
        ) {
          throw new Error(`Class ${index + 1} has invalid reminder timing.`);
        }
        if (
          fields.capacity?.trim() &&
          (!Number.isInteger(Number(fields.capacity)) || Number(fields.capacity) < 1)
        ) {
          throw new Error(`Class ${index + 1} has invalid capacity.`);
        }
        if (fields.rosterStudentIds !== undefined) {
          let roster: unknown;
          try {
            roster = JSON.parse(fields.rosterStudentIds);
          } catch {
            throw new Error(`Class ${index + 1} has invalid roster data.`);
          }
          if (
            !Array.isArray(roster) ||
            !roster.every(studentId => typeof studentId === 'string')
          ) {
            throw new Error(`Class ${index + 1} has invalid roster data.`);
          }
        }
      }
      if (kind === 'class-templates' && !fields.name?.trim()) {
        throw new Error(`Class template ${index + 1} in the backup needs a name.`);
      }
      if (kind === 'timer-presets') {
        if (!fields.name?.trim()) {
          throw new Error(`Timer preset ${index + 1} in the backup needs a name.`);
        }
        createSchedule(fields.rounds ?? '', fields.work ?? '', fields.rest ?? '');
      }
      if (kind === 'reusable-templates') {
        if (!fields.templateName?.trim() || !fields.targetKind || !fields.payload) {
          throw new Error(`Reusable template ${index + 1} is missing required data.`);
        }
        try {
          const payload: unknown = JSON.parse(fields.payload);
          if (!isObject(payload) || !Object.values(payload).every(value => typeof value === 'string')) {
            throw new Error();
          }
        } catch {
          throw new Error(`Reusable template ${index + 1} has invalid field data.`);
        }
      }

      records.push({
        kind,
        entry: { id: item.id, createdAt: item.createdAt, fields },
      });
    });
  }

  return { combos, customTechniques, records };
}
