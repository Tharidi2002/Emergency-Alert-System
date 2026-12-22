import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import dmeasLogoDark from './assets/images/dmeas-logo-dark.png';
import dmeasLogoStacked from './assets/images/dmeas-logo-stacked.png';
import { ROLE_PRESETS } from './src/constants/sampleStatusData';
import { DMEAS_COLORS } from './src/constants/theme';
import { SampleStatusProvider } from './src/context/SampleStatusContext';
import { StatusMonitoringScreen } from './src/screens/StatusMonitoringScreen';
import { StatusScreen } from './src/screens/StatusScreen';
import type { ActorSession, UserRole } from './src/types/status';

// Temporary standalone launcher for Module 04 development and demos.
// When Module 07 (Authentication & Role Navigation) merges, replace this shell
// with real login routing and mount the four screens from src/screens/status/.

type ShellView = 'portal' | 'health';

const ROLE_DESCRIPTIONS: Record<UserRole, { title: string; summary: string; accent: string }> = {
  Administrator: {
    title: 'Administrator Portal',
    summary: 'BR-10 derived disaster oversight, standalone closure controls, and status catalog.',
    accent: DMEAS_COLORS.cyberCobalt,
  },
  Government_Officer: {
    title: 'Government Officer Portal',
    summary: 'Authority-scoped incident allocations and response team dispatch status updates.',
    accent: DMEAS_COLORS.electricCyanDark,
  },
  Emergency_Team: {
    title: 'Emergency Responder Portal',
    summary: 'Assigned field incidents, operational status updates, and progress timelines.',
    accent: DMEAS_COLORS.safetyOrange,
  },
  Civilian: {
    title: 'Civilian Public Portal',
    summary: 'Read-only active disasters and sanitized public incident progress tracking.',
    accent: '#15803D',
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
      <View style={styles.root}>
        <View style={styles.navBar}>
          <View style={styles.brandGroup}>
            <Image
              accessibilityLabel="DMEAS Disaster Management and Emergency Alert System"
              resizeMode="contain"
              source={dmeasLogoDark}
              style={styles.navLogo}
            />
            {signedInActor ? (
              <View style={styles.sessionTag}>
                <View style={styles.sessionDot} />
                <Text style={styles.sessionTagText}>
                  {signedInActor.displayName} ({signedInActor.role.replace('_', ' ')})
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.navButtons}>
            {signedInActor && shellView === 'portal' ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setPreviewMode((prev) => !prev)}
                style={[styles.navButton, previewMode && styles.previewButtonActive]}
              >
                <Text
                  style={[styles.navButtonText, previewMode && styles.previewButtonTextActive]}
                >
                  {previewMode ? 'Dev Sample Data: ON' : 'Live API'}
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              accessibilityRole="button"
              onPress={() => setShellView((prev) => (prev === 'health' ? 'portal' : 'health'))}
              style={[styles.navButton, shellView === 'health' && styles.navButtonActive]}
            >
              <Text
                style={[styles.navButtonText, shellView === 'health' && styles.navButtonTextActive]}
              >
                {shellView === 'health' ? 'Back to Portal' : 'Service Health'}
              </Text>
            </Pressable>

            {signedInActor ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setSignedInActor(null);
                  setShellView('portal');
                }}
                style={styles.signOutButton}
              >
                <Text style={styles.signOutText}>Sign Out</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
        <View style={styles.navAccentLine} />

        <View style={styles.content}>
          {shellView === 'health' ? (
            <StatusScreen />
          ) : signedInActor ? (
            <StatusMonitoringScreen actor={signedInActor} previewMode={previewMode} />
          ) : (
            <ScrollView contentContainerStyle={styles.launcherScroll}>
              <View style={styles.launcherCard}>
                <View style={styles.launcherHero}>
                  <Image
                    accessibilityLabel="DMEAS Stacked Brand Logo"
                    resizeMode="contain"
                    source={dmeasLogoStacked}
                    style={styles.stackedLogo}
                  />
                  <Text style={styles.launcherTitle}>Module 04 Portal Launcher</Text>
                  <Text style={styles.launcherSubtitle}>
                    Temporary dev sign-in shell until Module 07 authentication is connected. Choose
                    a role workspace below to enter its dedicated screen.
                  </Text>
                </View>

                <View style={[styles.portalGrid, isWide && styles.portalGridWide]}>
                  {ROLE_PRESETS.map((preset) => {
                    const info = ROLE_DESCRIPTIONS[preset.role];
                    return (
                      <Pressable
                        accessibilityRole="button"
                        key={preset.role}
                        onPress={() => {
                          setSignedInActor(preset);
                          setShellView('portal');
                        }}
                        style={[
                          styles.portalOption,
                          { borderTopColor: info.accent },
                          isWide && styles.portalOptionWide,
                        ]}
                      >
                        <Text style={styles.portalOptionTitle}>{info.title}</Text>
                        <Text style={styles.portalOptionUser}>
                          Sign in as {preset.displayName} (ID #{preset.userId})
                        </Text>
                        <Text style={styles.portalOptionSummary}>{info.summary}</Text>
                        <Text style={styles.portalEnterLink}>Enter Workspace -&gt;</Text>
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

const styles = StyleSheet.create({
  root: {
    backgroundColor: DMEAS_COLORS.canvasBg,
    flex: 1,
  },
  navBar: {
    alignItems: 'center',
    backgroundColor: DMEAS_COLORS.cyberCobalt,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingVertical: 10,
  },
  navAccentLine: {
    backgroundColor: DMEAS_COLORS.electricCyan,
    height: 2,
    width: '100%',
  },
  brandGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
  navLogo: {
    height: 40,
    width: 150,
  },
  sessionTag: {
    alignItems: 'center',
    backgroundColor: DMEAS_COLORS.cyberCobaltLight,
    borderColor: '#254E78',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  sessionDot: {
    backgroundColor: DMEAS_COLORS.electricCyan,
    borderRadius: 999,
    height: 7,
    width: 7,
  },
  sessionTagText: {
    color: DMEAS_COLORS.neutralWhite,
    fontSize: 12,
    fontWeight: '600',
  },
  navButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  navButton: {
    backgroundColor: DMEAS_COLORS.cyberCobaltLight,
    borderColor: '#27527C',
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  navButtonActive: {
    backgroundColor: DMEAS_COLORS.electricCyan,
    borderColor: DMEAS_COLORS.electricCyan,
  },
  navButtonText: {
    color: DMEAS_COLORS.neutralWhite,
    fontSize: 13,
    fontWeight: '600',
  },
  navButtonTextActive: {
    color: DMEAS_COLORS.cyberCobalt,
    fontWeight: '700',
  },
  previewButtonActive: {
    backgroundColor: DMEAS_COLORS.safetyOrange,
    borderColor: DMEAS_COLORS.safetyOrange,
  },
  previewButtonTextActive: {
    color: DMEAS_COLORS.neutralWhite,
    fontWeight: '700',
  },
  signOutButton: {
    backgroundColor: '#7F1D1D',
    borderColor: '#B91C1C',
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  signOutText: {
    color: DMEAS_COLORS.neutralWhite,
    fontSize: 13,
    fontWeight: '600',
  },
  content: {
    flex: 1,
  },
  launcherScroll: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 28,
  },
  launcherCard: {
    backgroundColor: DMEAS_COLORS.neutralWhite,
    borderColor: DMEAS_COLORS.borderLight,
    borderRadius: 16,
    borderWidth: 1,
    maxWidth: 1080,
    padding: 28,
    width: '100%',
  },
  launcherHero: {
    alignItems: 'center',
    marginBottom: 24,
  },
  stackedLogo: {
    height: 128,
    marginBottom: 12,
    width: 140,
  },
  launcherTitle: {
    color: DMEAS_COLORS.cyberCobalt,
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
  },
  launcherSubtitle: {
    color: DMEAS_COLORS.mutedText,
    fontSize: 13,
    marginTop: 6,
    maxWidth: 620,
    textAlign: 'center',
  },
  portalGrid: {
    gap: 14,
  },
  portalGridWide: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  portalOption: {
    backgroundColor: '#F8FAFC',
    borderColor: DMEAS_COLORS.borderLight,
    borderRadius: 12,
    borderTopWidth: 4,
    borderWidth: 1,
    padding: 18,
  },
  portalOptionWide: {
    flexBasis: '48%',
    flexGrow: 1,
    minWidth: 300,
  },
  portalOptionTitle: {
    color: DMEAS_COLORS.cyberCobalt,
    fontSize: 16,
    fontWeight: '800',
  },
  portalOptionUser: {
    color: DMEAS_COLORS.electricCyanDark,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
  },
  portalOptionSummary: {
    color: DMEAS_COLORS.slateText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
  portalEnterLink: {
    color: DMEAS_COLORS.safetyOrange,
    fontSize: 12,
    fontWeight: '800',
    marginTop: 12,
  },
});
