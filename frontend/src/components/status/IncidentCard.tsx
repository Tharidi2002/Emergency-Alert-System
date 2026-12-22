import { Pressable, Text, View } from 'react-native';
import type { IncidentListItem } from '../../types/status';
import {
  formatCoordinates,
  formatTimestamp,
  getStatusBadgeTone,
} from '../../utils/statusFormatters';
import { StatusBadge } from '../StatusBadge';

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
      className={`rounded-xl border border-l-4 p-4 ${
        selected
          ? 'border-cobalt border-l-signalCyan bg-sky-50'
          : 'border-slate-200 border-l-slate-300 bg-white'
      }`}
      onPress={onPress}
    >
      <View className="flex-row flex-wrap items-start justify-between gap-2">
        <View className="shrink">
          <Text className="text-base font-bold text-slate-800">{incident.name}</Text>
          <Text className="mt-1 text-xs text-slate-500">
            Incident #{incident.incidentId} | {incident.disasterType} |{' '}
            {incident.linkedDisaster ? incident.linkedDisaster.disasterName : 'Unlinked incident'}
          </Text>
        </View>
        <View className="flex-row flex-wrap items-center gap-1.5">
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

      <View className="mt-2.5 flex-row flex-wrap items-center justify-between gap-3">
        <Text className="text-xs text-slate-500">
          Location: {formatCoordinates(incident.location)} | Recorded:{' '}
          {formatTimestamp(incident.recordedAt)}
        </Text>
        <Text className={`text-xs ${selected ? 'font-extrabold text-cobalt' : 'font-bold text-sky-600'}`}>
          {selected ? 'Inspecting' : 'View timeline ->'}
        </Text>
      </View>
    </Pressable>
  );
}
