// One button on a dashboard, with an icon, a title and a short explanation.

import { Image, Pressable, Text, View, type ImageSourcePropType } from 'react-native';

interface DashboardCardProps {
  icon: ImageSourcePropType;
  colour: string; // Background of the icon, for example bg-blue-600
  label: string;
  detail: string;
  onPress: () => void;
  danger?: boolean; // Red title, for actions like deleting an account
}

export function DashboardCard({
  icon,
  colour,
  label,
  detail,
  onPress,
  danger = false,
}: DashboardCardProps): React.JSX.Element {
  return (
    // One card in each row on a phone, and two on a wider screen.
    <View className="w-full p-2 sm:w-1/2">
      <Pressable
        role="button"
        onPress={onPress}
        className="h-full flex-row items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-brand hover:shadow-md active:bg-slate-50"
      >
        <View className={`h-12 w-12 items-center justify-center rounded-xl ${colour}`}>
          <Image source={icon} style={{ width: 24, height: 24 }} />
        </View>
        <View className="flex-1">
          <Text className={`text-base font-bold ${danger ? 'text-red-700' : 'text-navy'}`}>
            {label}
          </Text>
          <Text className="mt-1 text-sm leading-5 text-slate-600">{detail}</Text>
        </View>
        <Text className="text-2xl text-slate-400">›</Text>
      </Pressable>
    </View>
  );
}
