import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Text, View } from 'react-native';
import dmeasLogoLight from '../../assets/images/dmeas-logo-light.png';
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
    <View className="flex-1 items-center justify-center bg-[#EDF2F7] p-6">
      <View className="w-full max-w-[460px] items-center rounded-2xl border border-slate-200 border-t-4 border-t-cobalt bg-white p-7">
        <Image
          accessibilityLabel="DMEAS Logo"
          className="mb-4" style={{ width: 210, height: 54 }}
          resizeMode="contain"
          source={dmeasLogoLight}
        />
        <Text className="mb-3.5 text-xl font-extrabold text-cobalt">DMEAS Service Status</Text>
        {state.kind === 'loading' ? (
          <ActivityIndicator accessibilityLabel="Loading service status" color="#0A2540" />
        ) : state.kind === 'error' ? (
          <Text accessibilityRole="alert" className="text-base font-bold text-red-700">
            Backend API: unavailable
          </Text>
        ) : (
          <View className="items-center gap-1.5">
            <Text className="text-base font-semibold text-slate-800">
              Backend API: {state.health.api}
            </Text>
            <Text className="text-base font-semibold text-slate-800">
              MySQL DB: {state.health.database}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}
