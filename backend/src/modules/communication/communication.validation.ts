export class InvalidReferenceIdError extends Error {
  readonly statusCode = 400;
  readonly code = 'INVALID_REFERENCE_ID';

  constructor() {
    super('Reference ID must be a positive safe integer.');
    this.name = 'InvalidReferenceIdError';
  }
}

export class CommunicationReferenceNotFoundError extends Error {
  readonly statusCode = 404;
  readonly code = 'COMMUNICATION_REFERENCE_NOT_FOUND';

  constructor() {
    super('Referenced communication resource was not found.');
    this.name = 'CommunicationReferenceNotFoundError';
  }
}

// Reject malformed or unsafe IDs before they can become database query parameters.
export function parsePositiveId(value: unknown): number {
  if (typeof value === 'number') {
    if (Number.isSafeInteger(value) && value > 0) {
      return value;
    }
    throw new InvalidReferenceIdError();
  }

  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new InvalidReferenceIdError();
  }

  const parsedValue = Number(value);
  if (!Number.isSafeInteger(parsedValue)) {
    throw new InvalidReferenceIdError();
  }

  return parsedValue;
}

// Call this only with an identity resolved by trusted backend authentication, not a client body ID.
export async function requireExistingReference(
  value: unknown,
  exists: (id: number) => Promise<boolean>,
): Promise<number> {
  const id = parsePositiveId(value);
  if (!(await exists(id))) {
    throw new CommunicationReferenceNotFoundError();
  }
  return id;
}
