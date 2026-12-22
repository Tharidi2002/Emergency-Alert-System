import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { DMEAS_COLORS } from '../../constants/theme';
import { StatusBadge, type BadgeTone } from '../StatusBadge';
import { statusStyles as styles } from './statusStyles';

interface DetailInspectorProps {
  eyebrow: string;
  title: string;
  subtitle?: string;
  statusLabel?: string;
  statusTone?: BadgeTone;
  onClose?: () => void;
  children: ReactNode;
}

export function DetailInspector({
  eyebrow,
  title,
  subtitle,
  statusLabel,
  statusTone = 'info',
  onClose,
  children,
}: DetailInspectorProps): React.JSX.Element {
  return (
    <View style={styles.inspectorShell}>
      <View style={styles.inspectorAccentBar} />
      <View style={styles.inspectorHeader}>
        <View style={styles.inspectorHeaderText}>
          <Text style={styles.inspectorEyebrow}>{eyebrow}</Text>
          <Text style={styles.inspectorTitle}>{title}</Text>
          {subtitle ? <Text style={styles.inspectorSubtitle}>{subtitle}</Text> : null}
        </View>
        <View style={styles.badgeGroup}>
          {statusLabel ? <StatusBadge label={statusLabel} tone={statusTone} /> : null}
          {onClose ? (
            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              style={styles.inspectorCloseBtn}
            >
              <Text style={styles.inspectorCloseText}>Close</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <View style={styles.inspectorBody}>{children}</View>
    </View>
  );
}

interface InspectorEmptyStateProps {
  title: string;
  description: string;
  loading?: boolean;
  loadingLabel?: string;
}

export function InspectorEmptyState({
  title,
  description,
  loading = false,
  loadingLabel = 'Loading details',
}: InspectorEmptyStateProps): React.JSX.Element {
  if (loading) {
    return (
      <View style={styles.inspectorPlaceholder}>
        <ActivityIndicator accessibilityLabel={loadingLabel} color={DMEAS_COLORS.cyberCobalt} />
        <Text style={styles.mutedText}>Loading details...</Text>
      </View>
    );
  }

  return (
    <View style={styles.inspectorPlaceholder}>
      <Text style={styles.inspectorPlaceholderTitle}>{title}</Text>
      <Text style={styles.inspectorPlaceholderText}>{description}</Text>
    </View>
  );
}
