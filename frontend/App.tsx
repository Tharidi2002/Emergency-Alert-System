import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusMonitoringScreen } from './src/screens/StatusMonitoringScreen';
import { StatusScreen } from './src/screens/StatusScreen';

type AppView = 'monitor' | 'health';

export default function App(): React.JSX.Element {
  const [activeView, setActiveView] = useState<AppView>('monitor');

  return (
    <View style={styles.root}>
      <View style={styles.navBar}>
        <Text style={styles.brand}>DMEAS</Text>
        <View style={styles.navButtons}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setActiveView('monitor')}
            style={[styles.navButton, activeView === 'monitor' && styles.navButtonActive]}
          >
            <Text
              style={[styles.navButtonText, activeView === 'monitor' && styles.navButtonTextActive]}
            >
              M04 Status Monitor
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setActiveView('health')}
            style={[styles.navButton, activeView === 'health' && styles.navButtonActive]}
          >
            <Text
              style={[styles.navButtonText, activeView === 'health' && styles.navButtonTextActive]}
            >
              Service Health
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.content}>
        {activeView === 'monitor' ? <StatusMonitoringScreen /> : <StatusScreen />}
      </View>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: '#F8FAFC',
    flex: 1,
  },
  navBar: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderBottomColor: '#E2E8F0',
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
  },
  brand: {
    color: '#0F172A',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  navButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  navButton: {
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  navButtonActive: {
    backgroundColor: '#0F172A',
  },
  navButtonText: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '600',
  },
  navButtonTextActive: {
    color: '#FFFFFF',
  },
  content: {
    flex: 1,
  },
});
