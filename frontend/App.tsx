import './global.css';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Image, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import dmeasLogoDark from './assets/images/dmeas-logo-dark.png';
import dmeasLogoStacked from './assets/images/dmeas-logo-stacked.png';
import { ROLE_PRESETS } from './src/constants/sampleStatusData';
import { SampleStatusProvider } from './src/context/SampleStatusContext';
import { ReportsAnalyticsScreen } from './src/screens/reports';
import { StatusMonitoringScreen } from './src/screens/StatusMonitoringScreen';
import type { ActorSession, UserRole } from './src/types/status';

type ShellView = 'portal' | 'reports';

const ROLE_CARDS: Record<UserRole, { title: string; summary: string }> = {
  Administrator: {
    title: 'Administrator Portal',
    summary: 'Disaster oversight, closure controls, status catalog, and analytical reporting.',
  },
  Government_Officer: {
    title: 'Government Officer Portal',
    summary: 'Authority-scoped incident allocations, dispatch updates, and analytical reports.',
  },
  Emergency_Team: {
    title: 'Emergency Responder Portal',
    summary: 'Assigned field incidents, operational status updates, and progress timelines.',
  },
  Civilian: {
    title: 'Civilian Public Portal',
    summary: 'Read-only active disasters and sanitized public incident progress tracking.',
  },
};

export default function App(): React.JSX.Element {
  const { width } = useWindowDimensions();
  const isWide = width >= 820;

  const [shellView, setShellView] = useState<ShellView>('portal');
  const [signedInActor, setSignedInActor] = useState<ActorSession | null>(null);
  const [previewMode, setPreviewMode] = useState(false);

  const canAccessReports =
    signedInActor?.role === 'Administrator' || signedInActor?.role === 'Government_Officer';

  return (
    <SampleStatusProvider>
      <View className="flex-1 bg-[#EDF2F7]">
        <View className="flex-row flex-wrap items-center justify-between gap-3 bg-cobalt px-5 py-2.5">
          <View className="flex-row flex-wrap items-center gap-3.5">
            <Image
              accessibilityLabel="DMEAS Disaster Management and Emergency Alert System"
              style={{ width: 150, height: 40 }}
              resizeMode="contain"
              source={dmeasLogoDark}
            />
            {signedInActor ? (
              <View className="flex-row items-center gap-2 rounded-full border border-slate-600 bg-cobaltLight px-3 py-1">
                <View className="h-2 w-2 rounded-full bg-white" />
                <Text className="text-xs font-semibold text-white">
                  {signedInActor.displayName} ({signedInActor.role.replace('_', ' ')})
                </Text>
              </View>
            ) : null}
          </View>

          {signedInActor ? (
            <View className="flex-row flex-wrap gap-2">
              <Pressable
                accessibilityRole="button"
                className={`rounded-lg border px-3 py-1.5 ${
                  previewMode
                    ? 'border-alertOrange bg-alertOrange'
                    : 'border-slate-600 bg-cobaltLight'
                }`}
                onPress={() => setPreviewMode((prev) => !prev)}
              >
                <Text className="text-xs font-bold text-white">
                  {previewMode ? 'Sample Data: ON' : 'Live API'}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                className="rounded-lg border border-red-700 bg-red-900 px-3 py-1.5"
                onPress={() => {
                  setSignedInActor(null);
                  setShellView('portal');
                }}
              >
                <Text className="text-xs font-semibold text-white">Sign Out</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        <View className="flex-1">
          {signedInActor && shellView === 'reports' && canAccessReports ? (
            <ReportsAnalyticsScreen actor={signedInActor} previewMode={previewMode} />
          ) : signedInActor ? (
            <StatusMonitoringScreen actor={signedInActor} previewMode={previewMode} />
          ) : (
            <ScrollView
              contentContainerStyle={{
                alignItems: 'center',
                paddingHorizontal: 20,
                paddingVertical: 28,
              }}
            >
              <View className="w-full max-w-[1080px] rounded-2xl border border-slate-200 bg-white p-7">
                <View className="mb-6 items-center">
                  <Image
                    accessibilityLabel="DMEAS Stacked Brand Logo"
                    className="mb-3"
                    style={{ width: 140, height: 128 }}
                    resizeMode="contain"
                    source={dmeasLogoStacked}
                  />
                  <Text className="text-center text-2xl font-extrabold text-cobalt">
                    DMEAS Portal
                  </Text>
                  <Text className="mt-1.5 max-w-[620px] text-center text-sm text-slate-500">
                    Select a role workspace below to continue.
                  </Text>
                </View>

                <View className={isWide ? 'flex-row flex-wrap gap-3.5' : 'gap-3.5'}>
                  {ROLE_PRESETS.map((preset) => {
                    const info = ROLE_CARDS[preset.role];
                    const hasReports =
                      preset.role === 'Administrator' || preset.role === 'Government_Officer';

                    return (
                      <View
                        className={`justify-between rounded-xl border border-slate-200 bg-slate-50 p-4 ${
                          isWide ? 'min-w-[300px] basis-[48%] grow' : ''
                        }`}
                        key={preset.role}
                      >
                        <View>
                          <Text className="text-base font-extrabold text-cobalt">{info.title}</Text>
                          <Text className="mt-1 text-xs font-bold text-slate-600">
                            Sign in as {preset.displayName} (ID #{preset.userId})
                          </Text>
                          <Text className="mt-2 text-sm leading-5 text-slate-700">
                            {info.summary}
                          </Text>
                        </View>

                        <View className="mt-4 flex-row flex-wrap gap-2">
                          <Pressable
                            accessibilityRole="button"
                            className="rounded-lg bg-cobalt px-3.5 py-2"
                            onPress={() => {
                              setSignedInActor(preset);
                              setShellView('portal');
                            }}
                          >
                            <Text className="text-xs font-bold text-white">
                              {hasReports ? 'Status Monitoring' : 'Enter Workspace'}
                            </Text>
                          </Pressable>

                          {hasReports ? (
                            <Pressable
                              accessibilityRole="button"
                              className="rounded-lg border border-cobalt bg-white px-3.5 py-2"
                              onPress={() => {
                                setSignedInActor(preset);
                                setShellView('reports');
                              }}
                            >
                              <Text className="text-xs font-bold text-cobalt">
                                Reports & Analytics
                              </Text>
                            </Pressable>
                          ) : null}
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>
            </ScrollView>
          )}
        </View>
        <StatusBar style="light" />
      </View>
    </SampleStatusProvider>
  );
}
