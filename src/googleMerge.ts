export type EventVersion = { title: string; notes: string; date: string; time: string };
export const fields = ['title', 'notes', 'date', 'time'] as const;
export type EventField = typeof fields[number];

function same(a: EventVersion, b: EventVersion) {
  return fields.every(field => a[field] === b[field]);
}

export function mergeVersions(base: EventVersion, local: EventVersion | null, google: EventVersion | null) {
  if (!local || !google) {
    const remaining = local ?? google;
    if (remaining && !same(base, remaining)) return { conflict: ['deletion'] as const };
    return { value: null };
  }
  const localChoice = { ...local };
  const googleChoice = { ...google };
  const conflict: EventField[] = [];
  for (const field of fields) {
    if (local[field] === base[field]) localChoice[field] = google[field];
    else if (google[field] === base[field]) googleChoice[field] = local[field];
    else if (local[field] !== google[field]) conflict.push(field);
  }
  return conflict.length ? { conflict, localChoice, googleChoice } : { value: localChoice };
}

export function sameVersion(a: EventVersion | null, b: EventVersion | null) {
  return a && b ? same(a, b) : a === b;
}
