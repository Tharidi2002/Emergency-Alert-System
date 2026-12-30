import { StatusBar } from 'expo-status-bar';
import { StatusScreen } from './src/screens/StatusScreen';
import { CommunicationScreen } from './src/screens/CommunicationScreen';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

export default function App(): React.JSX.Element {
  const [screen, setScreen] = useState<'status' | 'communication'>('status');

  return (
    <>
      <View style={{ flexDirection: 'row', padding: 8, backgroundColor: '#ffffff' }}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setScreen('status')}
          style={{ marginRight: 8, padding: 8 }}
        >
          <Text>Status</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setScreen('communication')}
          style={{ padding: 8 }}
        >
          <Text>Communication</Text>
        </Pressable>
      </View>
      {screen === 'status' ? <StatusScreen /> : <CommunicationScreen />}
      <StatusBar style="auto" />
    </>
  );
}
