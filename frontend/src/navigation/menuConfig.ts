// The sidebar menu: which pages each type of user can open (BR-02).
//
// HOW TO ADD YOUR PAGE (for the team):
// 1. Add its key to MenuKey below.
// 2. Add one line to MENU: the key, label, icon, and the roles that may open it.
// 3. In App.tsx, find "ADD YOUR PAGE HERE" and return your screen for that key.
// Your screen needs no top bar and no sidebar. AppShell draws them.
// The backend must still check the role, because hiding a menu item is not security.

import type { ImageSourcePropType } from 'react-native';
import type { UserRole } from '../module07/services/api';

export type MenuKey =
  | 'dashboard'
  | 'new-reports'
  | 'manage-disasters'
  | 'create-disaster'
  | 'report-incident'
  | 'status-monitoring'
  | 'reports-analytics'
  | 'emergency-locations'
  | 'response-team-locations'
  | 'communication'
  | 'location'
  | 'profile';

export interface MenuItem {
  key: MenuKey;
  label: string;
  icon: ImageSourcePropType;
  roles: UserRole[];
}

const EVERYONE: UserRole[] = ['Administrator', 'Civilian', 'Government_Officer', 'Emergency_Team'];

// The sidebar shows the items in this order.
const MENU: MenuItem[] = [
  {
    key: 'dashboard',
    label: 'Home',
    icon: require('../../assets/icons/house.png'),
    roles: EVERYONE,
  },
  // Module 1: disaster reporting
  {
    key: 'new-reports',
    label: 'New reports',
    icon: require('../../assets/icons/clipboard-list.png'),
    roles: ['Administrator'],
  },
  {
    key: 'manage-disasters',
    label: 'Manage disasters',
    icon: require('../../assets/icons/triangle-alert.png'),
    roles: ['Administrator'],
  },
  {
    key: 'create-disaster',
    label: 'Create a disaster',
    icon: require('../../assets/icons/circle-plus.png'),
    roles: ['Administrator'],
  },
  {
    key: 'report-incident',
    label: 'Report an incident',
    icon: require('../../assets/icons/siren.png'),
    roles: ['Administrator', 'Civilian'],
  },
  // Module 4: disaster status monitoring
  {
    key: 'status-monitoring',
    label: 'Status monitoring',
    icon: require('../../assets/icons/activity.png'),
    roles: EVERYONE,
  },
  // Module 6: reporting and analytics
  {
    key: 'reports-analytics',
    label: 'Reports & analytics',
    icon: require('../../assets/icons/clipboard-list.png'),
    roles: ['Administrator', 'Government_Officer'],
  },
  // Module 5: maps and locations
  {
    key: 'emergency-locations',
    label: 'Emergency map',
    icon: require('../../assets/icons/map.png'),
    roles: ['Civilian'],
  },
  {
    key: 'response-team-locations',
    label: 'Response team map',
    icon: require('../../assets/icons/users.png'),
    roles: ['Government_Officer'],
  },
  // Module 8: chat, announcements, and emergency notifications.
  {
    key: 'communication',
    label: 'Communication',
    icon: require('../../assets/icons/message-square.png'),
    roles: EVERYONE,
  },
  {
    key: 'location',
    label: 'My location',
    icon: require('../../assets/icons/map-pin.png'),
    roles: EVERYONE,
  },
  // Module 7: accounts
  {
    key: 'profile',
    label: 'My profile',
    icon: require('../../assets/icons/user-round.png'),
    roles: ['Civilian'],
  },
];

export function getMenu(role: UserRole): MenuItem[] {
  return MENU.filter((item) => item.roles.includes(role));
}
