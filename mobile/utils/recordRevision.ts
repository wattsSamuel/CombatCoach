let revision = 0;

export function markRecordsChanged() {
  revision += 1;
}

export function getRecordsRevision() {
  return revision;
}
