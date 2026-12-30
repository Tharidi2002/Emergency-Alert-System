import { describe, expect, it, jest } from '@jest/globals';
import {
  confirmAuthorityAllocation, StaleSelectionError,
} from '../src/modules/emergency-alerts/authority.notification';

const authorities = [
  { id: 1, name: 'Fire and Rescue', disasterTypeIds: [1] },
  { id: 2, name: 'Medical Services', disasterTypeIds: [1, 2] },
  { id: 3, name: 'Police', disasterTypeIds: [3] },
];

const disaster = { id: 10, typeId: 1, verified: true };
const confirmation = { additionalIds: [], reviewedIds: [1, 2], confirmed: true };

function createNotifier(): jest.Mock<(disasterId: number, authorityId: number) => Promise<void>> {
  return jest.fn<(disasterId: number, authorityId: number) => Promise<void>>()
    .mockResolvedValue(undefined);
}

describe('Authority notification', () => {
  it('notifies matching and additional authorities after confirmation', async () => {
    const notify = createNotifier();
    const result = await confirmAuthorityAllocation(disaster, authorities, {
      additionalIds: [3, 1], reviewedIds: [3, 2, 1], confirmed: true,
    }, notify);

    expect(result).toEqual([1, 2, 3]);
    expect(notify).toHaveBeenCalledTimes(3);
    expect(notify).toHaveBeenCalledWith(10, 1);
    expect(notify).toHaveBeenCalledWith(10, 2);
    expect(notify).toHaveBeenCalledWith(10, 3);
  });

  it('sends nothing without administrator confirmation', async () => {
    const notify = createNotifier();
    await expect(confirmAuthorityAllocation(disaster, authorities, { ...confirmation, confirmed: false }, notify))
      .rejects.toThrow('Administrator confirmation is required.');
    expect(notify).not.toHaveBeenCalled();
  });

  it('sends nothing for an unverified disaster', async () => {
    const notify = createNotifier();
    await expect(confirmAuthorityAllocation({ ...disaster, verified: false }, authorities, confirmation, notify))
      .rejects.toThrow('Disaster must be verified first.');
    expect(notify).not.toHaveBeenCalled();
  });

  it('sends nothing if an additional authority is invalid', async () => {
    const notify = createNotifier();
    await expect(confirmAuthorityAllocation(disaster, authorities, { ...confirmation, additionalIds: [99] }, notify))
      .rejects.toThrow('Unknown authority ID.');
    expect(notify).not.toHaveBeenCalled();
  });

  it('rejects an empty selection', async () => {
    const notify = createNotifier();
    await expect(confirmAuthorityAllocation(disaster, [], { ...confirmation, reviewedIds: [] }, notify))
      .rejects.toThrow('No authorities selected.');
    expect(notify).not.toHaveBeenCalled();
  });

  it('checks every recipient before sending even if the selection size is unchanged', async () => {
    const notify = createNotifier();
    const review = { ...confirmation, reviewedIds: [1, 3] };
    await expect(confirmAuthorityAllocation(disaster, authorities, review, notify))
      .rejects.toThrow(StaleSelectionError);
    expect(notify).not.toHaveBeenCalled();
  });
});