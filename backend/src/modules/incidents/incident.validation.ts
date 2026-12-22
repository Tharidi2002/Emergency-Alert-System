// This file checks the incident report form before it is saved.

// The details every new incident report must have.
export interface NewIncident {
  name: string;
  description: string;
  latitude: number;
  longitude: number;
  disasterTypeId: number;
  severityLevelId: number;
}

// The result is either a valid incident or a list of error messages.
export type ValidationResult =
  { valid: true; incident: NewIncident } | { valid: false; errors: string[] };

// Checks that the value is text and is not empty.
function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

// Checks that the value is a whole number above 0, like a database ID.
function isId(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

// Checks that the value is a number between min and max.
function isBetween(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && value >= min && value <= max;
}

// Checks the whole form. "body" is the data sent by the user.
export function validateIncident(body: unknown): ValidationResult {
  // If nothing was sent, use an empty object so the code does not crash.
  const data = (body ?? {}) as Record<string, unknown>;

  // Take each field out of the data.
  const { name, description, latitude, longitude, disasterTypeId, severityLevelId } = data;

  // Every mistake we find is added to this list.
  const errors: string[] = [];

  // Name is required. The database allows up to 100 characters.
  if (!isText(name)) {
    errors.push('Name is required.');
  } else if (name.trim().length > 100) {
    errors.push('Name must be 100 characters or fewer.');
  }

  // Description is required.
  if (!isText(description)) {
    errors.push('Description is required.');
  }

  // The location must be a real point on the map.
  if (!isBetween(latitude, -90, 90)) {
    errors.push('Latitude must be a number between -90 and 90.');
  }
  if (!isBetween(longitude, -180, 180)) {
    errors.push('Longitude must be a number between -180 and 180.');
  }

  // The user must choose a disaster type and a severity level.
  if (!isId(disasterTypeId)) {
    errors.push('Disaster type is required.');
  }
  if (!isId(severityLevelId)) {
    errors.push('Severity level is required.');
  }

  // If there are any mistakes, stop here and return them all.
  if (errors.length > 0) {
    return { valid: false, errors };
  }

  // Everything is correct, so return the clean data.
  // trim() removes extra spaces from the start and end of the text.
  return {
    valid: true,
    incident: {
      name: (name as string).trim(),
      description: (description as string).trim(),
      latitude: latitude as number,
      longitude: longitude as number,
      disasterTypeId: disasterTypeId as number,
      severityLevelId: severityLevelId as number,
    },
  };
}
