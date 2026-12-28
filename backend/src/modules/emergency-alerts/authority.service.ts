export interface Authority {
  id: number;
  name: string;
  disasterTypeIds: number[];
}

export interface VerifiedDisaster {
  id: number;
  typeId: number;
  verified: boolean;
}

export function suggestAuthorities(
  disaster: VerifiedDisaster,
  authorities: Authority[]
): Authority[] {
  if (!disaster.verified) {
    throw new Error('Disaster must be verified first.');
  }

  return authorities.filter(authority =>
    authority.disasterTypeIds.includes(disaster.typeId)
  );
}

export function selectAuthorities(
  disaster: VerifiedDisaster,
  authorities: Authority[],
  additionalIds: number[] = []
): Authority[] {
  const selected = new Map<number, Authority>();

  for (const authority of suggestAuthorities(disaster, authorities)) {
    selected.set(authority.id, authority);
  }

  for (const id of additionalIds) {
    const authority = authorities.find(item => item.id === id);

    if (!authority) {
      throw new Error('Unknown authority ID.');
    }

    selected.set(authority.id, authority);
  }

  return Array.from(selected.values());
}