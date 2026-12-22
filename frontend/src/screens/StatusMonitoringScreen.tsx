import {
  AdminStatusDashboardScreen,
  CivilianIncidentProgressScreen,
  OfficerDispatchMonitorScreen,
  ResponderAssignmentsScreen,
  type RoleStatusScreenProps,
} from './status';

/**
 * Role-dispatched entry point for Module 04.
 * Module 07 (Auth & Navigation) can either mount this component with the logged-in
 * user session or mount the four individual screens directly in separate role navigators.
 */
export function StatusMonitoringScreen({
  actor,
  previewMode = false,
}: RoleStatusScreenProps): React.JSX.Element {
  switch (actor.role) {
    case 'Administrator':
      return <AdminStatusDashboardScreen actor={actor} previewMode={previewMode} />;
    case 'Government_Officer':
      return <OfficerDispatchMonitorScreen actor={actor} previewMode={previewMode} />;
    case 'Emergency_Team':
      return <ResponderAssignmentsScreen actor={actor} previewMode={previewMode} />;
    case 'Civilian':
      return <CivilianIncidentProgressScreen actor={actor} previewMode={previewMode} />;
  }
}
