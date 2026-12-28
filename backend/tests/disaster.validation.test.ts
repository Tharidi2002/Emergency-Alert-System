import { describe, expect, it } from '@jest/globals';
import { isValidDescription } from '../src/modules/disaster-reporting/disaster.validation';

describe('Disaster report description', () => {
  it('accepts a valid description', () => {
    expect(isValidDescription('Flooding near the road')).toBe(true);
  });

  it('rejects empty descriptions', () => {
    expect(isValidDescription('')).toBe(false);
  });

  it('rejects spaces only', () => {
    expect(isValidDescription('   ')).toBe(false);
  });

  it('rejects non-text values', () => {
    expect(isValidDescription(123)).toBe(false);
  });
});