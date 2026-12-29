import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { getHealth, type HealthResponse } from '../module07/services/api';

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
      <Text style={styles.title}>DMEAS Service Status</Text>
      {state.kind === 'loading' ? (
        <ActivityIndicator accessibilityLabel="Loading service status" />
      ) : state.kind === 'error' ? (
        <Text accessibilityRole="alert">Backend API: unavailable</Text>
      ) : (
        <>
          <Text>Backend API: {state.health.api}</Text>
          <Text>MySQL DB: {state.health.database}</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 16,
  },
});

// For web, localhost points to the computer hosting the API. In Expo Go on a phone,
// use the development computer's LAN IP because localhost would point to the phone.
