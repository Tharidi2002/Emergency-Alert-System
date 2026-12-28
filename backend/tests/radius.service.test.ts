import { resolveNotificationRadius } from '../src/modules/emergency-alerts/radius.service';

describe('Notification radius', () => {
  it('uses the configured radius', () => {
    expect(resolveNotificationRadius(5)).toBe(5);
  });

  it('uses an administrator override', () => {
    expect(resolveNotificationRadius(5, 8)).toBe(8);
  });

  it('rejects a missing radius', () => {
    expect(() => resolveNotificationRadius(null)).toThrow();
  });

  it('rejects an invalid override', () => {
    expect(() => resolveNotificationRadius(5, -2)).toThrow();
  });
});