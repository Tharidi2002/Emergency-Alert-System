import { describe, expect, it } from '@jest/globals';
import { validateIncident } from '../src/modules/incidents/incident.validation';

const goodReport = {
  name: 'Flood on Main Street',
  description: 'Water is entering houses.',
  latitude: 6.9271,
  longitude: 79.8612,
  disasterTypeId: 1,
  severityLevelId: 2,
};

describe('validateIncident', () => {
  it('accepts a complete report', () => {
    expect(validateIncident(goodReport)).toEqual({ valid: true, incident: goodReport });
  });

  it('rejects a report with no name', () => {
    expect(validateIncident({ ...goodReport, name: '' })).toEqual({
      valid: false,
      errors: ['Name is required.'],
    });
  });

  it('rejects a location that is not on the map', () => {
    expect(validateIncident({ ...goodReport, latitude: 200 })).toEqual({
      valid: false,
      errors: ['Latitude must be a number between -90 and 90.'],
    });
  });
});
