import './global.css';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Image, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import dmeasLogoDark from './assets/images/dmeas-logo-dark.png';
import dmeasLogoStacked from './assets/images/dmeas-logo-stacked.png';
import { ROLE_PRESETS } from './src/constants/sampleStatusData';
import { SampleStatusProvider } from './src/context/SampleStatusContext';
import { StatusMonitoringScreen } from './src/screens/StatusMonitoringScreen';
import { StatusScreen } from './src/screens/StatusScreen';
import type { ActorSession, UserRole } from './src/types/status';

type ShellView = 'portal' | 'health';

const ROLE_CARDS: Record<UserRole, { title: string; summary: string; borderClass: string }> = {
  Administrator: {
    title: 'Administrator Portal',
    summary: 'BR-10 derived disaster oversight, standalone closure controls, and status catalog.',
    borderClass: 'border-t-cobalt',
  },
  Government_Officer: {
    title: 'Government Officer Portal',
    summary: 'Authority-scoped incident allocations and response team dispatch status updates.',
    borderClass: 'border-t-sky-600',
  },
  Emergency_Team: {
    title: 'Emergency Responder Portal',
    summary: 'Assigned field incidents, operational status updates, and progress timelines.',
    borderClass: 'border-t-alertOrange',
  },
  Civilian: {
    title: 'Civilian Public Portal',
    summary: 'Read-only active disasters and sanitized public incident progress tracking.',
    borderClass: 'border-t-green-700',
  },
};

export default function App(): React.JSX.Element {
  const { width } = useWindowDimensions();
  const isWide = width >= 820;

  const [shellView, setShellView] = useState<ShellView>('portal');
  const [signedInActor, setSignedInActor] = useState<ActorSession | null>(null);
  const [previewMode, setPreviewMode] = useState(false);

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
              <View className="flex-row items-center gap-2 rounded-full border border-sky-800 bg-cobaltLight px-3 py-1">
                <View className="h-2 w-2 rounded-full bg-signalCyan" />
                <Text className="text-xs font-semibold text-white">
                  {signedInActor.displayName} ({signedInActor.role.replace('_', ' ')})
                </Text>
              </View>
            ) : null}
          </View>

          <View className="flex-row flex-wrap gap-2">
            {signedInActor && shellView === 'portal' ? (
              <Pressable
                accessibilityRole="button"
                className={`rounded-lg border px-3 py-1.5 ${
                  previewMode
                    ? 'border-alertOrange bg-alertOrange'
                    : 'border-sky-800 bg-cobaltLight'
                }`}
                onPress={() => setPreviewMode((prev) => !prev)}
              >
                <Text className="text-xs font-bold text-white">
                  {previewMode ? 'Dev Sample Data: ON' : 'Live API'}
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              accessibilityRole="button"
              className={`rounded-lg border px-3 py-1.5 ${
                shellView === 'health'
                  ? 'border-signalCyan bg-signalCyan'
                  : 'border-sky-800 bg-cobaltLight'
              }`}
              onPress={() => setShellView((prev) => (prev === 'health' ? 'portal' : 'health'))}
            >
              <Text
                className={`text-xs font-bold ${
                  shellView === 'health' ? 'text-cobalt' : 'text-white'
                }`}
              >
                {shellView === 'health' ? 'Back to Portal' : 'Service Health'}
              </Text>
            </Pressable>

            {signedInActor ? (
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
            ) : null}
          </View>
        </View>
        <View className="h-0.5 w-full bg-signalCyan" />

        <View className="flex-1">
          {shellView === 'health' ? (
            <StatusScreen />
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
                    className="mb-3" style={{ width: 140, height: 128 }}
                    resizeMode="contain"
                    source={dmeasLogoStacked}
                  />
                  <Text className="text-center text-2xl font-extrabold text-cobalt">
                    Module 04 Portal Launcher
                  </Text>
                  <Text className="mt-1.5 max-w-[620px] text-center text-sm text-slate-500">
                    Temporary dev sign-in shell until Module 07 authentication is connected. Choose
                    a role workspace below to enter its dedicated screen.
                  </Text>
                </View>

                <View className={isWide ? 'flex-row flex-wrap gap-3.5' : 'gap-3.5'}>
                  {ROLE_PRESETS.map((preset) => {
                    const info = ROLE_CARDS[preset.role];
                    return (
                      <Pressable
                        accessibilityRole="button"
                        className={`rounded-xl border border-slate-200 border-t-4 bg-slate-50 p-4 ${info.borderClass} ${
                          isWide ? 'min-w-[300px] basis-[48%] grow' : ''
                        }`}
                        key={preset.role}
                        onPress={() => {
                          setSignedInActor(preset);
                          setShellView('portal');
                        }}
                      >
                        <Text className="text-base font-extrabold text-cobalt">{info.title}</Text>
                        <Text className="mt-1 text-xs font-bold text-sky-600">
                          Sign in as {preset.displayName} (ID #{preset.userId})
                        </Text>
                        <Text className="mt-2 text-sm leading-5 text-slate-700">
                          {info.summary}
                        </Text>
                        <Text className="mt-3 text-xs font-extrabold text-alertOrange">
                          Enter Workspace {'->'}
                        </Text>
                      </Pressable>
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
