// The navy bar with the DMEAS logo. AppShell shows it at the top of every page.

import { useContext, type ReactNode } from 'react';
import { Image, StatusBar, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

interface AppHeaderProps {
  left?: ReactNode; // Shown before the logo, for example the menu button
  children?: ReactNode; // Shown on the right side
}

export function AppHeader({ left, children }: AppHeaderProps): React.JSX.Element {
  // Space for the phone's top bar (clock and battery). It is 0 in a web browser.
  const topSpace = useContext(SafeAreaInsetsContext)?.top ?? StatusBar.currentHeight ?? 0;

  return (
    <View className="bg-navy" style={{ paddingTop: topSpace }}>
      <View className="flex-row items-center justify-between px-4 py-3">
        <View className="flex-row items-center gap-2">
          {left}
          <Image
            source={require('../../assets/images/dmeas-logo.png')}
            accessibilityLabel="DMEAS logo"
            resizeMode="contain"
            style={{ width: 125, height: 36 }}
          />
        </View>
        <View className="flex-row items-center gap-3">{children}</View>
      </View>
    </View>
  );
}
