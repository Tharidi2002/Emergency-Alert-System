import { Pressable, Text, View } from 'react-native';
import type { IncidentListItem } from '../../types/status';
import {
  formatCoordinates,
  formatTimestamp,
  getStatusBadgeTone,
} from '../../utils/statusFormatters';
import { StatusBadge } from '../StatusBadge';
import { statusStyles as styles } from './statusStyles';

interface IncidentCardProps {
  incident: IncidentListItem;
  selected?: boolean;
  onPress: () => void;
}

export function IncidentCard({
  incident,
  selected = false,
  onPress,
}: IncidentCardProps): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.card, selected && styles.cardSelected]}
    >
      <View style={styles.cardHeader}>
        <View style={styles.cardTitleGroup}>
          <Text style={styles.cardTitle}>{incident.name}</Text>
          <Text style={styles.cardMeta}>
            Incident #{incident.incidentId} | {incident.disasterType} |{' '}
            {incident.linkedDisaster ? incident.linkedDisaster.disasterName : 'Unlinked incident'}
          </Text>
        </View>
        <View style={styles.badgeGroup}>
          <StatusBadge
            customBackground={incident.severityColor || '#475569'}
            label={incident.severityLevel}
          />
          <StatusBadge
            label={incident.currentStatus}
            tone={getStatusBadgeTone(incident.currentStatus)}
          />
        </View>
      </View>

      <View style={styles.metaFooter}>
        <Text style={styles.cardMeta}>
          Location: {formatCoordinates(incident.location)} | Recorded:{' '}
          {formatTimestamp(incident.recordedAt)}
        </Text>
        <Text style={selected ? styles.inspectHintActive : styles.inspectHint}>
          {selected ? 'Inspecting' : 'View timeline ->'}
        </Text>
      </View>
    </Pressable>
  );
}
