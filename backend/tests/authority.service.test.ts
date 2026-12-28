import { describe, expect, it } from '@jest/globals';
import {
  suggestAuthorities,
  selectAuthorities,
  type Authority,
} from '../src/modules/emergency-alerts/authority.service';

const authorities: Authority[] = [
  { id: 1, name: 'Fire and Rescue', disasterTypeIds: [1] },
  { id: 2, name: 'Medical Services', disasterTypeIds: [1, 2] },
  { id: 3, name: 'Police', disasterTypeIds: [3] },
];

const disaster = { id: 10, typeId: 1, verified: true };

describe('Authority selection', () => {
  it('suggests matching authorities', () => {
    const result = suggestAuthorities(disaster, authorities);
    expect(result.map(item => item.id)).toEqual([1, 2]);
  });

  it('allows an admin to add another authority', () => {
    const result = selectAuthorities(disaster, authorities, [3]);
    expect(result.map(item => item.id)).toEqual([1, 2, 3]);
  });

  it('prevents duplicate selections', () => {
    const result = selectAuthorities(disaster, authorities, [1, 1]);
    expect(result.map(item => item.id)).toEqual([1, 2]);
  });

  it('rejects unknown authorities', () => {
    expect(() => selectAuthorities(disaster, authorities, [99]))
      .toThrow('Unknown authority ID.');
  });

  it('rejects unverified disasters', () => {
    expect(() => suggestAuthorities({ ...disaster, verified: false }, authorities))
      .toThrow('Disaster must be verified first.');
  });
});