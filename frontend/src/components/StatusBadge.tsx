import { Text, View } from 'react-native';

export type BadgeTone = 'info' | 'success' | 'warning' | 'danger' | 'neutral' | 'brand' | 'alert';

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
  customBackground?: string | null;
}

const TONE_CLASSES: Record<BadgeTone, { box: string; text: string }> = {
  info: { box: 'bg-sky-100', text: 'text-sky-700' },
  success: { box: 'bg-green-100', text: 'text-green-700' },
  warning: { box: 'bg-amber-100', text: 'text-amber-700' },
  danger: { box: 'bg-red-100', text: 'text-red-700' },
  neutral: { box: 'bg-slate-200', text: 'text-slate-700' },
  brand: { box: 'bg-cobalt', text: 'text-white' },
  alert: { box: 'bg-alertOrange', text: 'text-white' },
};

export function StatusBadge({
  label,
  tone = 'info',
  customBackground,
}: StatusBadgeProps): React.JSX.Element {
  const colors = TONE_CLASSES[tone];
  const hasCustomColor = Boolean(customBackground && customBackground.trim().length > 0);

  return (
    <View
      className={`rounded-full px-2.5 py-1 ${hasCustomColor ? '' : colors.box}`}
      style={hasCustomColor ? { backgroundColor: customBackground as string } : undefined}
    >
      <Text className={`text-[11px] font-bold ${hasCustomColor ? 'text-white' : colors.text}`}>
        {label}
      </Text>
    </View>
  );
}
