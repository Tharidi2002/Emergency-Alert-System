export function isValidDescription(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}