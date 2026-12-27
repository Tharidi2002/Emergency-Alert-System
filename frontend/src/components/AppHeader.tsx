// The navy bar with the DMEAS logo. Any screen can use it.

import type { ReactNode } from 'react';
import { Image, View } from 'react-native';

interface AppHeaderProps {
  children?: ReactNode; // Shown on the right side, for example the bell
}

export function AppHeader({ children }: AppHeaderProps): React.JSX.Element {
  return (
    <View className="flex-row items-center justify-between bg-navy px-5 py-3">
      <Image
        source={require('../../assets/images/dmeas-logo.png')}
        accessibilityLabel="DMEAS logo"
        resizeMode="contain"
        style={{ width: 140, height: 40 }}
      />
      {children}
    </View>
  );
}
