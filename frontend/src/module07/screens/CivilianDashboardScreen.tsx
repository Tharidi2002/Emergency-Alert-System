import React from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import type { NotificationItem, PersonalProfile, UserSession } from '../services/api';

interface CivilianDashboardScreenProps {
  session: UserSession;
  profile: PersonalProfile | null;
  notifications: NotificationItem[];
  onProfile: () => void;
  onLocation: () => void;
  onEmergencyMap?: () => void;
  onRefreshEmergencyInformation?: () => void;
  refreshingEmergencyInformation?: boolean;
  onDelete: () => void;
  onLogout: () => void;
}

export default function CivilianDashboardScreen({
  session,
  profile,
  notifications,
  onProfile,
  onLocation,
  onEmergencyMap,
  onRefreshEmergencyInformation,
  refreshingEmergencyInformation = false,
  onDelete,
  onLogout,
}: CivilianDashboardScreenProps): React.JSX.Element {
  return (
    <ScrollView className="flex-1 bg-slate-50" contentContainerStyle={{ padding: 20 }}>
      <View className="mx-auto w-full max-w-3xl">
        <View className="rounded-3xl bg-dmeas-navy p-6">
          <View className="flex-row items-center justify-between">
            <View>
              <Text className="text-sm text-slate-300">Civilian dashboard</Text>
              <Text className="mt-1 text-3xl font-extrabold text-white">
                Hello, {profile?.firstName || session.user.username}
              </Text>
            </View>
            <Pressable onPress={onLogout}>
              <Text className="font-semibold text-dmeas-orange">Sign out</Text>
            </Pressable>
          </View>
          <Text className="mt-4 text-sm leading-5 text-slate-300">
            Stay informed, keep your personal information current, and report emergencies when the
            incident reporting service is enabled.
          </Text>
        </View>

        <View className="mt-5 flex-row flex-wrap gap-3">
          <DashboardAction
            label="My profile"
            detail="View or update your details"
            onPress={onProfile}
          />
          <DashboardAction
            label="My location"
            detail="Manage tracking consent and pin"
            onPress={onLocation}
          />
          <DashboardAction
            label="Emergency map"
            detail="View shelters, hospitals, safe points and routes"
            onPress={() => onEmergencyMap?.()}
          />
          <DashboardAction
            label="Report incident"
            detail="Incident reporting module"
            onPress={() =>
              Alert.alert(
                'Coming next',
                'The incident reporting workflow will be connected to the dashboard next.',
              )
            }
          />
          <DashboardAction
            label="Delete account"
            detail="Request account deactivation"
            onPress={onDelete}
            danger
          />
        </View>

        <View className="mt-5 rounded-3xl bg-white p-5">
          <View className="flex-row items-center justify-between">
            <Text className="text-xl font-bold text-dmeas-navy">Emergency information</Text>
            <Pressable
              onPress={onRefreshEmergencyInformation}
              disabled={refreshingEmergencyInformation}
              accessibilityLabel="Refresh emergency information"
              className="rounded-lg bg-dmeas-cyan px-3 py-2"
            >
              {refreshingEmergencyInformation ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text className="text-xs font-bold text-dmeas-navy">Refresh</Text>
              )}
            </Pressable>
          </View>
          {notifications.length === 0 ? (
            <Text className="mt-3 text-sm text-slate-500">
              No emergency notifications are available.
            </Text>
          ) : (
            notifications.map((notification) => (
              <View key={notification.notificationId} className="mt-3 rounded-2xl bg-orange-50 p-4">
                <Text className="font-semibold text-dmeas-navy">
                  {notification.event.replaceAll('_', ' ')}
                </Text>
                <Text className="mt-1 text-sm text-slate-600">{notification.message}</Text>
              </View>
            ))
          )}
        </View>
      </View>
    </ScrollView>
  );
}

function DashboardAction({
  label,
  detail,
  onPress,
  danger = false,
}: {
  label: string;
  detail: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable onPress={onPress} className="min-w-[46%] flex-1 rounded-2xl bg-white p-4">
      <Text className={`font-bold ${danger ? 'text-red-600' : 'text-dmeas-navy'}`}>{label}</Text>
      <Text className="mt-1 text-xs leading-4 text-slate-500">{detail}</Text>
    </Pressable>
  );
}
