import { StyleSheet, Text, View } from 'react-native';
import { DMEAS_COLORS } from '../constants/theme';

export type BadgeTone = 'info' | 'success' | 'warning' | 'danger' | 'neutral' | 'brand' | 'alert';

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
  customBackground?: string | null;
}

const TONE_STYLES: Record<BadgeTone, { bg: string; text: string }> = {
  info: { bg: '#E0F2FE', text: '#0369A1' },
  success: { bg: DMEAS_COLORS.successBg, text: DMEAS_COLORS.successText },
  warning: { bg: DMEAS_COLORS.warningBg, text: DMEAS_COLORS.warningText },
  danger: { bg: DMEAS_COLORS.dangerBg, text: DMEAS_COLORS.dangerText },
  neutral: { bg: '#E2E8F0', text: '#334155' },
  brand: { bg: DMEAS_COLORS.cyberCobalt, text: DMEAS_COLORS.neutralWhite },
  alert: { bg: DMEAS_COLORS.safetyOrange, text: DMEAS_COLORS.neutralWhite },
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
    letterSpacing: 0.2,
  },
});
