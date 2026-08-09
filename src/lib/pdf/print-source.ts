export type PrintSource = 'library' | 'template';

export function normalizePrintSource(value: unknown): PrintSource {
  return value === 'library' ? 'library' : 'template';
}
