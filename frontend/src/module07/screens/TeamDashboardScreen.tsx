import React from 'react';
import { ScrollView, Text, View, type ImageSourcePropType } from 'react-native';
import { AdminNumbers } from '../../components/AdminNumbers';
import { DashboardCard } from '../../components/DashboardCard';
import { NotificationList } from '../../components/NotificationList';
import type { NotificationItem, UserSession } from '../services/api';

export type AdminPage = 'new-reports' | 'manage-disasters' | 'create-disaster' | 'report-incident';

interface AdminCard {
  page: AdminPage;
  label: string;
  detail: string;
  icon: ImageSourcePropType;
  colour: string;
}

// The Module 1 pages that only administrators can open.
const ADMIN_CARDS: AdminCard[] = [
  {
    page: 'new-reports',
    label: 'New reports',
    detail: 'Verify or reject reports from civilians.',
    icon: require('../../../assets/icons/clipboard-list.png'),
    colour: 'bg-orange-700',
  },
  {
    page: 'manage-disasters',
    label: 'Manage disasters',
    detail: 'See and edit disasters and their reports.',
    icon: require('../../../assets/icons/triangle-alert.png'),
    colour: 'bg-red-700',
  },
  {
    page: 'create-disaster',
    label: 'Create a disaster',
    detail: 'For a disaster with no reports yet.',
    icon: require('../../../assets/icons/circle-plus.png'),
    colour: 'bg-violet-700',
  },
  {
    page: 'report-incident',
    label: 'Report an incident',
    detail: 'Send an incident report yourself.',
    icon: require('../../../assets/icons/siren.png'),
    colour: 'bg-emerald-700',
  },
];

interface TeamDashboardScreenProps {
  session: UserSession;
  notifications: NotificationItem[];
  onLocation: () => void;
  onTeamLocations?: () => void;
  onShareLocation?: () => void;
  onAdminPage?: (page: AdminPage) => void;
}

export default function TeamDashboardScreen({
  session,
  notifications,
  onLocation,
  onTeamLocations,
  onShareLocation,
  onAdminPage,
}: TeamDashboardScreenProps): React.JSX.Element {
  const { role } = session.user;
  const isAdmin = role === 'Administrator';

  // Issue: The testing-side header referenced an undefined onLogout prop and an unimported Pressable.
  // Preserve that conflicting header as comments; the PR #4 header below supports role-aware cards.
  // <ScrollView className="flex-1 bg-slate-50" contentContainerStyle={{ padding: 20 }}>
  //   <View className="mx-auto w-full max-w-3xl">
  //     <View className="rounded-3xl bg-dmeas-navy p-6">
  //       <View className="flex-row items-center justify-between">
  //         <View>
  //           <Text className="text-sm text-slate-300">DMEAS operations</Text>
  //           <Text className="mt-1 text-2xl font-extrabold text-white">
  //             {session.user.role.replaceAll('_', ' ')}
  //           </Text>
  //         </View>
  //         <Pressable onPress={onLogout}>
  //           <Text className="font-semibold text-dmeas-orange">Sign out</Text>
  //         </Pressable>
  //       </View>
  return (
    <View className="flex-1 bg-page">
      <ScrollView>
        {/* Welcome area */}
        <View className="bg-navy pb-20 pt-6">
          <View className="w-full max-w-6xl self-center px-5">
            <Text className="text-sm font-semibold text-cyan">DMEAS operations</Text>
            <Text className="mt-1 text-3xl font-extrabold text-white">
              {role.replaceAll('_', ' ')}
            </Text>
            <Text className="mt-2 text-sm leading-5 text-slate-200">
              Your access is limited to permissions assigned to this account. Location tracking
              helps coordinate emergency operations.
            </Text>
            {isAdmin && <AdminNumbers />}
          </View>
        </View>

        {/* -mt-14 pulls the cards up over the navy area */}
        <View className="-mt-14 w-full max-w-6xl self-center px-3 pb-8 lg:flex-row lg:items-start">
          <View className="flex-row flex-wrap lg:flex-1">
            {isAdmin &&
              ADMIN_CARDS.map(({ page, ...card }) => (
                <DashboardCard key={page} {...card} onPress={() => onAdminPage?.(page)} />
              ))}
            <DashboardCard
              icon={require('../../../assets/icons/map-pin.png')}
              colour="bg-blue-700"
              label="Location tracking"
              detail="Review consent or pin your operational location."
              onPress={onLocation}
            />
            {role === 'Emergency_Team' && (
              <DashboardCard
                icon={require('../../../assets/icons/map.png')}
                colour="bg-emerald-700"
                label="Share current location"
                detail="Send an enabled GPS location update to your authority."
                onPress={() => onShareLocation?.()}
              />
            )}
            {role === 'Government_Officer' && (
              <DashboardCard
                icon={require('../../../assets/icons/users.png')}
                colour="bg-emerald-700"
                label="Response team map"
                detail="View shared team locations and their last update times."
                onPress={() => onTeamLocations?.()}
              />
            )}
          </View>

          <View className="p-2 lg:w-[420px]">
            <View className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <Text className="text-lg font-bold text-navy">Notifications</Text>
              <NotificationList
                notifications={notifications}
                emptyText="No notifications are available."
              />
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
