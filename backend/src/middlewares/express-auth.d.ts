declare module 'express-serve-static-core' {
  interface Request {
    auth?: import('./authenticatedUser').AuthenticatedUserContext;
  }
}
