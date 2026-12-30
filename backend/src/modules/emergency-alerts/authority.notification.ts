import {
  selectAuthorities,
  type Authority,
  type VerifiedDisaster,
} from './authority.service';

export type AuthorityNotifier = (
  disasterId: number,
  authorityId: number
) => Promise<void>;

interface AuthorityConfirmation {
  additionalIds: number[];
  reviewedIds: number[];
  confirmed: boolean;
}

export class StaleSelectionError extends Error {
  constructor() {
    super('Authority selection changed. Review the authorities again.');
  }
}

export async function confirmAuthorityAllocation(
  disaster: VerifiedDisaster,
  authorities: Authority[],
  { additionalIds, reviewedIds, confirmed }: AuthorityConfirmation,
  notify: AuthorityNotifier
): Promise<number[]> {
  if (confirmed !== true) {
    throw new Error('Administrator confirmation is required.');
  }

  if (reviewedIds.length === 0) {
    throw new Error('No authorities selected.');
  }

  const selectedIds = selectAuthorities(disaster, authorities, additionalIds)
    .map(authority => authority.id);
  const reviewed = new Set(reviewedIds);
  if (selectedIds.length !== reviewed.size || selectedIds.some(id => !reviewed.has(id))) {
    throw new StaleSelectionError();
  }

  for (const id of selectedIds) {
    await notify(disaster.id, id);
  }

  return selectedIds;
}