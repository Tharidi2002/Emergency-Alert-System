import { StyleSheet, Text, View } from 'react-native';

export type BadgeTone = 'info' | 'success' | 'warning' | 'danger' | 'neutral';

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
  customBackground?: string | null;
}

const TONE_STYLES: Record<BadgeTone, { bg: string; text: string }> = {
  info: { bg: '#E0F2FE', text: '#0369A1' },
  success: { bg: '#DCFCE7', text: '#15803D' },
  warning: { bg: '#FEF3C7', text: '#B45309' },
  danger: { bg: '#FEE2E2', text: '#B91C1C' },
  neutral: { bg: '#F1F5F9', text: '#334155' },
};

export function StatusBadge({
  label,
  tone = 'info',
  customBackground,
}: StatusBadgeProps): React.JSX.Element {
  const palette = TONE_STYLES[tone];
  const useCustom = Boolean(customBackground && customBackground.trim().length > 0);

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: useCustom ? (customBackground as string) : palette.bg },
      ]}
    >
      <Text style={[styles.text, { color: useCustom ? '#FFFFFF' : palette.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
  },
});
