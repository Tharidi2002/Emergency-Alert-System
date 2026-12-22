import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import dmeasLogoLight from '../../assets/images/dmeas-logo-light.png';
import { DMEAS_COLORS } from '../constants/theme';
import { getHealth, type HealthResponse } from '../services/api';

type ScreenState =
  | { kind: 'loading' }
  | { kind: 'loaded'; health: HealthResponse }
  | { kind: 'error' };

export function StatusScreen(): React.JSX.Element {
  const [state, setState] = useState<ScreenState>({ kind: 'loading' });

  useEffect(() => {
    let active = true;
    getHealth()
      .then((health) => {
        if (active) {
          setState({ kind: 'loaded', health });
        }
      })
      .catch(() => {
        if (active) {
          setState({ kind: 'error' });
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Image
          accessibilityLabel="DMEAS Logo"
          resizeMode="contain"
          source={dmeasLogoLight}
          style={styles.logo}
        />
        <Text style={styles.title}>DMEAS Service Status</Text>
        {state.kind === 'loading' ? (
          <ActivityIndicator
            accessibilityLabel="Loading service status"
            color={DMEAS_COLORS.cyberCobalt}
          />
        ) : state.kind === 'error' ? (
          <Text accessibilityRole="alert" style={styles.errorText}>
            Backend API: unavailable
          </Text>
        ) : (
          <View style={styles.statusList}>
            <Text style={styles.statusItem}>Backend API: {state.health.api}</Text>
            <Text style={styles.statusItem}>MySQL DB: {state.health.database}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    backgroundColor: DMEAS_COLORS.canvasBg,
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    alignItems: 'center',
    backgroundColor: DMEAS_COLORS.neutralWhite,
    borderColor: DMEAS_COLORS.borderLight,
    borderRadius: 14,
    borderTopColor: DMEAS_COLORS.cyberCobalt,
    borderTopWidth: 4,
    borderWidth: 1,
    maxWidth: 460,
    padding: 28,
    width: '100%',
  },
  logo: {
    height: 54,
    marginBottom: 16,
    width: 210,
  },
  title: {
    color: DMEAS_COLORS.cyberCobalt,
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 14,
  },
  statusList: {
    alignItems: 'center',
    gap: 6,
  },
  statusItem: {
    color: DMEAS_COLORS.slateText,
    fontSize: 15,
    fontWeight: '600',
  },
  errorText: {
    color: DMEAS_COLORS.dangerText,
    fontSize: 15,
    fontWeight: '700',
  },
});
