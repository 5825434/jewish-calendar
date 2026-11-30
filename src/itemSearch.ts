const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('he');

export function matchesSearch(query: string, ...values: string[]) {
  const text = normalize(values.join(' '));
  return normalize(query).trim().split(/\s+/).every(part => text.includes(part));
}
