import {
  selectAuthorities,
  type Authority,
  type VerifiedDisaster,
} from './authority.service';

export type AuthorityNotifier = (
  disasterId: number,
  authorityId: number
) => Promise<void>;

export async function confirmAuthorityAllocation(
  disaster: VerifiedDisaster,
  authorities: Authority[],
  additionalIds: number[],
  confirmed: boolean,
  notify: AuthorityNotifier
): Promise<number[]> {
  if (!confirmed) {
    throw new Error('Administrator confirmation is required.');
  }

  const selected = selectAuthorities(disaster, authorities, additionalIds);

  if (selected.length === 0) {
    throw new Error('No authorities selected.');
  }

  for (const authority of selected) {
    await notify(disaster.id, authority.id);
  }

  return selected.map(authority => authority.id);
}