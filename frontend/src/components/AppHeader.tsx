// The navy bar with the DMEAS logo. Any screen can use it.

import { useContext, type ReactNode } from 'react';
import { Image, StatusBar, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

interface AppHeaderProps {
  children?: ReactNode; // Shown on the right side, for example the bell
}

export function AppHeader({ children }: AppHeaderProps): React.JSX.Element {
  // Space for the phone's top bar (clock and battery). It is 0 in a web browser.
  const topSpace = useContext(SafeAreaInsetsContext)?.top ?? StatusBar.currentHeight ?? 0;

  return (
    <View className="bg-navy" style={{ paddingTop: topSpace }}>
      <View className="flex-row items-center justify-between px-5 py-3">
        <Image
          source={require('../../assets/images/dmeas-logo.png')}
          accessibilityLabel="DMEAS logo"
          resizeMode="contain"
          style={{ width: 140, height: 40 }}
        />
        {children}
      </View>
    </View>
  );
}
