import { Text, View } from 'react-native';
import type {
  DisasterHistoryItem,
  IncidentHistoryItem,
  TeamStatusHistoryItem,
} from '../../types/status';
import { formatTimestamp } from '../../utils/statusFormatters';
import { statusStyles as styles } from './statusStyles';

interface StatusTimelineProps {
  heading: string;
  entries: ReadonlyArray<IncidentHistoryItem | DisasterHistoryItem>;
  emptyText?: string;
}

export function StatusTimeline({
  heading,
  entries,
  emptyText = 'No status transitions recorded yet.',
}: StatusTimelineProps): React.JSX.Element {
  return (
    <>
      <Text style={styles.sectionHeading}>{heading}</Text>
      {entries.length === 0 ? (
        <Text style={styles.mutedText}>{emptyText}</Text>
      ) : (
        entries.map((entry) => (
          <View key={entry.historyId} style={styles.timelineItem}>
            <Text style={styles.subCardTitle}>
              {entry.previousStatus
                ? `${entry.previousStatus} -> ${entry.statusName}`
                : `Initial: ${entry.statusName}`}
            </Text>
            <Text style={styles.cardMeta}>
              Scope: {entry.statusScope} | By:{' '}
              {entry.changedByName ??
                (entry.changedByUserId !== null ? `User #${entry.changedByUserId}` : 'Authorized Staff')}
            </Text>
            <Text style={styles.cardMeta}>{formatTimestamp(entry.effectedAt)}</Text>
          </View>
        ))
      )}
    </>
  );
}

interface TeamNotesTimelineProps {
  entries: ReadonlyArray<TeamStatusHistoryItem>;
}

export function TeamNotesTimeline({ entries }: TeamNotesTimelineProps): React.JSX.Element | null {
  if (entries.length === 0) {
    return null;
  }

  return (
    <>
      <Text style={styles.sectionHeading}>Team Deployment & Field Notes</Text>
      {entries.map((entry) => (
        <View key={entry.historyId} style={styles.timelineItem}>
          <Text style={styles.subCardTitle}>
            {entry.previousStatus
              ? `${entry.previousStatus} -> ${entry.statusName}`
              : `Initial: ${entry.statusName}`}
          </Text>
          {entry.notes ? <Text style={styles.bodyText}>{entry.notes}</Text> : null}
          <Text style={styles.cardMeta}>
            By: {entry.changedByName ?? 'Responder'} | {formatTimestamp(entry.changedAt)}
          </Text>
        </View>
      ))}
    </>
  );
}
