import { Text, View } from 'react-native';

interface MetricBarRowProps {
  label: string;
  valueText: string;
  percent: number;
  barColor?: string;
  subText?: string;
}

export function MetricBarRow({
  label,
  valueText,
  percent,
  barColor = '#0c2742',
  subText,
}: MetricBarRowProps): React.JSX.Element {
  const safePercent = Math.max(4, Math.min(100, percent));

  return (
    <View className="gap-1.5">
      <View className="flex-row items-center justify-between gap-2">
        <Text className="text-sm font-semibold text-slate-800">{label}</Text>
        <Text className="text-xs font-bold text-slate-600">{valueText}</Text>
      </View>
      <View className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
        <View
          className="h-full rounded-full"
          style={{ width: `${safePercent}%`, backgroundColor: barColor }}
        />
      </View>
      {subText ? <Text className="text-xs text-slate-500">{subText}</Text> : null}
    </View>
  );
}
