export class RegistrationError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string,
  ) {
    super(message);
    this.name = 'RegistrationError';
  }
}

export class AuthenticationError extends Error {
  public readonly statusCode = 401;
  public readonly code = 'INVALID_CREDENTIALS';

  constructor(message = 'Invalid username or password.') {
    super(message);
    this.name = 'AuthenticationError';
  }
}

export class AuthorizationError extends Error {
  public readonly statusCode = 403;
  public readonly code = 'FORBIDDEN';

  constructor(message = 'You are not authorized to access this resource.') {
    super(message);
    this.name = 'AuthorizationError';
  }
}
