import { Pressable, Text } from 'react-native';

export function SignOutButton({ onPress }: { onPress: () => void }): React.JSX.Element {
  return (
    <Pressable
      role="button"
      onPress={onPress}
      className="rounded-lg border border-white/50 px-3 py-2 hover:bg-white/10"
    >
      <Text className="text-sm font-bold text-white">Sign out</Text>
    </Pressable>
  );
}
