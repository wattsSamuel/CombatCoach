import { Entry, Fields, Kind, list, remove, save } from './records';

export type ReusableTemplate = Entry & {
  fields: Fields & {
    templateName: string;
    targetKind: Kind;
    payload: string;
  };
};

export async function getTemplates(kind: Kind): Promise<ReusableTemplate[]> {
  const rows = await list('reusable-templates');
  return rows.filter(row => row.fields.targetKind === kind) as ReusableTemplate[];
}

export async function saveTemplate(
  kind: Kind,
  name: string,
  fields: Fields,
  id?: string
): Promise<string> {
  const payload = JSON.parse(JSON.stringify(fields)) as Fields;
  delete payload.seriesId;
  delete payload.seriesIndex;
  delete payload.seriesCount;
  delete payload.notificationId;
  delete payload.classNotificationId;
  delete payload.date;
  delete payload.startDate;
  delete payload.endDate;
  delete payload.status;
  delete payload.attendance;
  delete payload.attendedStudentIds;
  delete payload.doneSteps;
  return save(
    'reusable-templates',
    {
      templateName: name.trim(),
      targetKind: kind,
      payload: JSON.stringify(payload),
    },
    id
  );
}

export function applyTemplate(template: ReusableTemplate): Fields {
  const fields = JSON.parse(template.fields.payload) as Fields;
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) {
    throw new Error('This template contains invalid field data.');
  }
  return fields;
}

export async function deleteTemplate(id: string): Promise<void> {
  await remove('reusable-templates', id);
}
