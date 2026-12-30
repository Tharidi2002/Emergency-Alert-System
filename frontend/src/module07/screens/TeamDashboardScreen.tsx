import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import type { NotificationItem, UserSession } from '../services/api';

interface TeamDashboardScreenProps {
  session: UserSession;
  notifications: NotificationItem[];
  onLocation: () => void;
  onTeamLocations?: () => void;
  onShareLocation?: () => void;
  onLogout: () => void;
}

export default function TeamDashboardScreen({ session, notifications, onLocation, onTeamLocations, onShareLocation, onLogout }: TeamDashboardScreenProps): React.JSX.Element {
  return (
    <ScrollView className="flex-1 bg-slate-50" contentContainerStyle={{ padding: 20 }}>
      <View className="mx-auto w-full max-w-3xl">
        <View className="rounded-3xl bg-dmeas-navy p-6">
          <View className="flex-row items-center justify-between">
            <View>
              <Text className="text-sm text-slate-300">DMEAS operations</Text>
              {/* Issue: replace replaces only one underscore in roles with multiple underscores.
                  replaceAll makes role labels complete and user-friendly. */}
              {/* Original expression: session.user.role.replace('_', ' ') */}
              <Text className="mt-1 text-2xl font-extrabold text-white">{session.user.role.replaceAll('_', ' ')}</Text>
            </View>
            <Pressable onPress={onLogout}><Text className="font-semibold text-dmeas-orange">Sign out</Text></Pressable>
          </View>
          <Text className="mt-4 text-sm leading-5 text-slate-300">
            Your access is limited to permissions assigned to this account. Location tracking helps coordinate emergency operations.
          </Text>
        </View>
        <Pressable onPress={onLocation} className="mt-5 rounded-2xl bg-white p-5">
          <Text className="text-lg font-bold text-dmeas-navy">Location tracking</Text>
          <Text className="mt-1 text-sm text-slate-500">Review consent or pin your operational location.</Text>
        </Pressable>
        {session.user.role === 'Emergency_Team' && (
          <Pressable onPress={() => onShareLocation?.()} className="mt-3 rounded-2xl bg-white p-5">
            <Text className="text-lg font-bold text-dmeas-navy">Share current location</Text>
            <Text className="mt-1 text-sm text-slate-500">Send an enabled GPS location update to your authority.</Text>
          </Pressable>
        )}
        {session.user.role === 'Government_Officer' && (
          <Pressable onPress={() => onTeamLocations?.()} className="mt-3 rounded-2xl bg-white p-5">
            <Text className="text-lg font-bold text-dmeas-navy">Response team map</Text>
            <Text className="mt-1 text-sm text-slate-500">View shared team locations and their last update times.</Text>
          </Pressable>
        )}
        <View className="mt-5 rounded-3xl bg-white p-5">
          <Text className="text-xl font-bold text-dmeas-navy">Notifications</Text>
          {notifications.length === 0 ? (
            <Text className="mt-3 text-sm text-slate-500">No notifications are available.</Text>
          ) : notifications.map((item) => (
            <View key={item.notificationId} className="mt-3 rounded-2xl bg-orange-50 p-4">
              <Text className="font-semibold text-dmeas-navy">{item.event.replaceAll('_', ' ')}</Text>
              <Text className="mt-1 text-sm text-slate-600">{item.message}</Text>
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}
