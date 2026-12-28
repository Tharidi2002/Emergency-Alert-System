import { resolveNotificationRadius } from './radius.service';

export class RadiusStore {
  private configurations = new Map<string, number>();
  private overrides = new Map<number, number>();

  saveConfiguration(typeId: number, severityId: number, radius: number): void {
    const validRadius = resolveNotificationRadius(radius);
    this.configurations.set(`${typeId}:${severityId}`, validRadius);
  }

  saveOverride(disasterId: number, radius: number): void {
    this.overrides.set(disasterId, resolveNotificationRadius(radius));
  }

  getRadius(typeId: number, severityId: number, disasterId?: number): number {
    const configured = this.configurations.get(`${typeId}:${severityId}`) ?? null;
    const override = disasterId === undefined
      ? null
      : this.overrides.get(disasterId) ?? null;

    return resolveNotificationRadius(configured, override);
  }
}