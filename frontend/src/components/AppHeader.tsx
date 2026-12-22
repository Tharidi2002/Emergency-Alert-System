// The navy bar with the DMEAS logo. Any screen can use it.

import { Image, View } from 'react-native';

export function AppHeader(): React.JSX.Element {
  return (
    <View className="bg-navy px-5 py-3">
      <Image
        source={require('../../assets/images/dmeas-logo.png')}
        accessibilityLabel="DMEAS logo"
        resizeMode="contain"
        style={{ width: 140, height: 40 }}
      />
    </View>
  );
}
