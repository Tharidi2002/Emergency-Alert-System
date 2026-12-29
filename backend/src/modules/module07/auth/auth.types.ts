export type UserRole =
  | 'Administrator'
  | 'Civilian'
  | 'Government_Officer'
  | 'Emergency_Team';

export interface AuthenticatedUser {
  userId: number;
  username: string;
  role: UserRole;
  authorityTypeId: number | null;
}
