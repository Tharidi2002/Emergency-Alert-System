import { describe, expect, it, jest } from '@jest/globals';
import { confirmAuthorityAllocation } from '../src/modules/emergency-alerts/authority.notification';

const authorities = [
  { id: 1, name: 'Fire and Rescue', disasterTypeIds: [1] },
  { id: 2, name: 'Medical Services', disasterTypeIds: [1, 2] },
  { id: 3, name: 'Police', disasterTypeIds: [3] },
];

const disaster = { id: 10, typeId: 1, verified: true };

function createNotifier(): jest.Mock<(disasterId: number, authorityId: number) => Promise<void>> {
  return jest.fn<(disasterId: number, authorityId: number) => Promise<void>>()
    .mockResolvedValue(undefined);
}

describe('Authority notification', () => {
  it('notifies matching and additional authorities after confirmation', async () => {
    const notify = createNotifier();
    const result = await confirmAuthorityAllocation(disaster, authorities, [3, 1], true, notify);

    expect(result).toEqual([1, 2, 3]);
    expect(notify).toHaveBeenCalledTimes(3);
    expect(notify).toHaveBeenCalledWith(10, 1);
    expect(notify).toHaveBeenCalledWith(10, 2);
    expect(notify).toHaveBeenCalledWith(10, 3);
  });

  it('sends nothing without administrator confirmation', async () => {
    const notify = createNotifier();
    await expect(confirmAuthorityAllocation(disaster, authorities, [], false, notify))
      .rejects.toThrow('Administrator confirmation is required.');
    expect(notify).not.toHaveBeenCalled();
  });

  it('sends nothing for an unverified disaster', async () => {
    const notify = createNotifier();
    await expect(confirmAuthorityAllocation({ ...disaster, verified: false }, authorities, [], true, notify))
      .rejects.toThrow('Disaster must be verified first.');
    expect(notify).not.toHaveBeenCalled();
  });

  it('sends nothing if an additional authority is invalid', async () => {
    const notify = createNotifier();
    await expect(confirmAuthorityAllocation(disaster, authorities, [99], true, notify))
      .rejects.toThrow('Unknown authority ID.');
    expect(notify).not.toHaveBeenCalled();
  });

  it('rejects an empty selection', async () => {
    const notify = createNotifier();
    await expect(confirmAuthorityAllocation(disaster, [], [], true, notify))
      .rejects.toThrow('No authorities selected.');
    expect(notify).not.toHaveBeenCalled();
  });
});