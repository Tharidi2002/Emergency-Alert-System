export const PERMISSIONS = {
  USERS_MANAGE: 'users.manage',
  AUTHORITIES_MANAGE: 'authorities.manage',
  AUTHORITY_TEAMS_READ: 'authority.teams.read',
  AUTHORITY_TEAMS_MANAGE: 'authority.teams.manage',
  AUTHORITY_INCIDENTS_READ: 'authority.incidents.read',
  AUTHORITY_INCIDENTS_MANAGE: 'authority.incidents.manage',
  INCIDENTS_REPORT: 'incidents.report',
  PROFILE_READ_OWN: 'profile.read_own',
  PROFILE_UPDATE_OWN: 'profile.update_own',
  TEAM_ASSIGNMENTS_READ_OWN: 'team.assignments.read_own',
  TEAM_ASSIGNMENTS_UPDATE_OWN: 'team.assignments.update_own',
  TEAM_STATUS_UPDATE_OWN: 'team.status.update_own',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
