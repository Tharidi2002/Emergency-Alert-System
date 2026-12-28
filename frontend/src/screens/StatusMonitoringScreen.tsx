import {
  AdminStatusDashboardScreen,
  CivilianIncidentProgressScreen,
  OfficerDispatchMonitorScreen,
  ResponderAssignmentsScreen,
  type RoleStatusScreenProps,
} from './status';

export function StatusMonitoringScreen({
  actor,
}: RoleStatusScreenProps): React.JSX.Element {
  switch (actor.role) {
    case 'Administrator':
      return <AdminStatusDashboardScreen actor={actor} />;
    case 'Government_Officer':
      return <OfficerDispatchMonitorScreen actor={actor} />;
    case 'Emergency_Team':
      return <ResponderAssignmentsScreen actor={actor} />;
    case 'Civilian':
      return <CivilianIncidentProgressScreen actor={actor} />;
  }
}
