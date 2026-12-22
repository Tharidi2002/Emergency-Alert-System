import { Pressable, Text, View } from 'react-native';
import type { DisasterStatusOverview } from '../../types/status';
import { formatCoordinates, getStatusBadgeTone } from '../../utils/statusFormatters';
import { StatusBadge } from '../StatusBadge';
import { statusStyles as styles } from './statusStyles';

interface DisasterCardProps {
  disaster: DisasterStatusOverview;
  selected?: boolean;
  onPress: () => void;
  showSourceDetail?: boolean;
}

export function DisasterCard({
  disaster,
  selected = false,
  onPress,
  showSourceDetail = true,
}: DisasterCardProps): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.card, selected && styles.cardSelected]}
    >
      <View style={styles.cardHeader}>
        <View style={styles.cardTitleGroup}>
          <Text style={styles.cardTitle}>{disaster.disasterName}</Text>
          <Text style={styles.cardMeta}>
            #{disaster.disasterId} | {disaster.disasterType} | {disaster.linkedIncidentCount} linked
            incident(s)
          </Text>
        </View>
        <View style={styles.badgeGroup}>
          <StatusBadge
            customBackground={disaster.severityColor || '#475569'}
            label={disaster.severityLevel}
          />
          <StatusBadge
            label={disaster.displayStatus}
            tone={getStatusBadgeTone(disaster.displayStatus, disaster.eligibleForClosure)}
          />
        </View>
      </View>

      {disaster.description ? <Text style={styles.bodyText}>{disaster.description}</Text> : null}

      <View style={styles.metaFooter}>
        <View style={styles.filterRow}>
          {showSourceDetail ? (
            <Text style={styles.metaChip}>
              Source:{' '}
              {disaster.statusSource === 'derived'
                ? 'Derived from incidents (BR-10)'
                : 'Direct admin status'}
            </Text>
          ) : null}
          <Text style={styles.metaChip}>Location: {formatCoordinates(disaster.location)}</Text>
        </View>
        <Text style={selected ? styles.inspectHintActive : styles.inspectHint}>
          {selected ? 'Inspecting' : 'Inspect details ->'}
        </Text>
      </View>
    </Pressable>
  );
}
