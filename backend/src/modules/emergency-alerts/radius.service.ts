export function resolveNotificationRadius(
  configuredRadius: number | null,
  overrideRadius: number | null = null
): number {
  const radius = overrideRadius ?? configuredRadius;

  if (radius === null || !Number.isFinite(radius) || radius <= 0) {
    throw new Error('A valid notification radius is required.');
  }

  return radius;
}