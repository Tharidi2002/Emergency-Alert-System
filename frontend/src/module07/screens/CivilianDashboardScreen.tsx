import React from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { DashboardCard } from '../../components/DashboardCard';
import { NotificationList } from '../../components/NotificationList';
import type { NotificationItem, PersonalProfile, UserSession } from '../services/api';

interface CivilianDashboardScreenProps {
  session: UserSession;
  profile: PersonalProfile | null;
  notifications: NotificationItem[];
  onProfile: () => void;
  onLocation: () => void;
  onEmergencyMap?: () => void;
  onReportIncident?: () => void;
  onRefreshEmergencyInformation?: () => void;
  refreshingEmergencyInformation?: boolean;
  onDelete: () => void;
}

export default function CivilianDashboardScreen({
  session,
  profile,
  notifications,
  onProfile,
  onLocation,
  onEmergencyMap,
  onReportIncident,
  onRefreshEmergencyInformation,
  refreshingEmergencyInformation = false,
  onDelete,
}: CivilianDashboardScreenProps): React.JSX.Element {
  return (
    <View className="flex-1 bg-page">
      <ScrollView>
        {/* Welcome area */}
        <View className="bg-navy pb-20 pt-6">
          <View className="w-full max-w-6xl self-center px-5">
            <Text className="text-sm font-semibold text-cyan">Civilian dashboard</Text>
            <Text className="mt-1 text-3xl font-extrabold text-white">
              Hello, {profile?.firstName || session.user.username}
            </Text>
            <Text className="mt-2 text-base leading-6 text-slate-200">
              Stay informed, and report an emergency as soon as you see it.
            </Text>
          </View>
        </View>

        {/* -mt-14 pulls the cards up over the navy area */}
        <View className="-mt-14 w-full max-w-6xl self-center px-3 pb-8">
          {/* The most important action is the biggest */}
          <View className="p-2">
            <Pressable
              role="button"
              onPress={() => onReportIncident?.()}
              className="flex-row items-center gap-4 rounded-2xl bg-brand p-6 shadow-md hover:opacity-90 active:opacity-80"
            >
              <View className="h-14 w-14 items-center justify-center rounded-2xl bg-navy">
                <Image
                  source={require('../../../assets/icons/siren.png')}
                  style={{ width: 30, height: 30 }}
                />
              </View>
              <View className="flex-1">
                <Text className="text-xl font-extrabold text-navy">Report incident</Text>
                <Text className="mt-1 text-sm font-medium text-navy">
                  Tell us about an emergency near you
                </Text>
              </View>
              <Text className="text-3xl text-navy">›</Text>
            </Pressable>
          </View>

          {/* Side by side on a computer, one under the other on a phone */}
          <View className="lg:flex-row lg:items-start">
            <View className="flex-row flex-wrap lg:flex-1">
              <DashboardCard
                icon={require('../../../assets/icons/map.png')}
                colour="bg-emerald-700"
                label="Emergency map"
                detail="View shelters, hospitals, safe points and routes"
                onPress={() => onEmergencyMap?.()}
              />
              <DashboardCard
                icon={require('../../../assets/icons/map-pin.png')}
                colour="bg-blue-700"
                label="My location"
                detail="Needed to warn you about disasters near you"
                onPress={onLocation}
              />
              <DashboardCard
                icon={require('../../../assets/icons/user-round.png')}
                colour="bg-violet-700"
                label="My profile"
                detail="View or update your details"
                onPress={onProfile}
              />
              <DashboardCard
                icon={require('../../../assets/icons/trash-2.png')}
                colour="bg-red-700"
                label="Delete account"
                detail="Request account deactivation"
                onPress={onDelete}
                danger
              />
            </View>

            <View className="p-2 lg:w-[420px]">
              <View className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <View className="flex-row items-center justify-between gap-3">
                  <Text className="flex-1 text-lg font-bold text-navy">Emergency information</Text>
                  <Pressable
                    role="button"
                    onPress={onRefreshEmergencyInformation}
                    disabled={refreshingEmergencyInformation}
                    accessibilityLabel="Refresh emergency information"
                    className="rounded-lg bg-navy px-3 py-2 hover:opacity-90"
                  >
                    {refreshingEmergencyInformation ? (
                      <ActivityIndicator color="white" />
                    ) : (
                      <Text className="text-xs font-bold text-white">Refresh</Text>
                    )}
                  </Pressable>
                </View>
                <NotificationList
                  notifications={notifications}
                  emptyText="No emergency notifications are available."
                />
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
