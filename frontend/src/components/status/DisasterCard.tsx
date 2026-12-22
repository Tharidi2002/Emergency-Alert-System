import { Pressable, Text, View } from 'react-native';
import type { DisasterStatusOverview } from '../../types/status';
import { formatCoordinates, getStatusBadgeTone } from '../../utils/statusFormatters';
import { StatusBadge } from '../StatusBadge';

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
      className={`rounded-xl border border-l-4 p-4 ${
        selected
          ? 'border-cobalt border-l-signalCyan bg-sky-50'
          : 'border-slate-200 border-l-slate-300 bg-white'
      }`}
      onPress={onPress}
    >
      <View className="flex-row flex-wrap items-start justify-between gap-2">
        <View className="shrink">
          <Text className="text-base font-bold text-slate-800">{disaster.disasterName}</Text>
          <Text className="mt-1 text-xs text-slate-500">
            #{disaster.disasterId} | {disaster.disasterType} | {disaster.linkedIncidentCount} linked
            incident(s)
          </Text>
        </View>
        <View className="flex-row flex-wrap items-center gap-1.5">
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

      {disaster.description ? (
        <Text className="mt-2 text-sm leading-5 text-slate-700">{disaster.description}</Text>
      ) : null}

      <View className="mt-2.5 flex-row flex-wrap items-center justify-between gap-3">
        <View className="flex-row flex-wrap gap-3">
          {showSourceDetail ? (
            <Text className="text-xs text-slate-600">
              Source:{' '}
              {disaster.statusSource === 'derived'
                ? 'Derived from incidents (BR-10)'
                : 'Direct admin status'}
            </Text>
          ) : null}
          <Text className="text-xs text-slate-600">
            Location: {formatCoordinates(disaster.location)}
          </Text>
        </View>
        <Text className={`text-xs ${selected ? 'font-extrabold text-cobalt' : 'font-bold text-sky-600'}`}>
          {selected ? 'Inspecting' : 'Inspect details ->'}
        </Text>
      </View>
    </Pressable>
  );
}
