import { Text, View } from 'react-native';
import type {
  DisasterHistoryItem,
  IncidentHistoryItem,
  TeamStatusHistoryItem,
} from '../../types/status';
import { formatTimestamp } from '../../utils/statusFormatters';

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
      <Text className="mb-1.5 mt-3.5 text-xs font-extrabold uppercase tracking-wide text-cobalt">
        {heading}
      </Text>
      {entries.length === 0 ? (
        <Text className="text-sm text-slate-500">{emptyText}</Text>
      ) : (
        entries.map((entry) => (
          <View
            className="mt-2 rounded-lg border border-sky-100 border-l-4 border-l-sky-600 bg-white px-3 py-2.5"
            key={entry.historyId}
          >
            <Text className="text-sm font-bold text-slate-800">
              {entry.previousStatus
                ? `${entry.previousStatus} -> ${entry.statusName}`
                : `Initial: ${entry.statusName}`}
            </Text>
            <Text className="mt-1 text-xs text-slate-500">
              Scope: {entry.statusScope} | By:{' '}
              {entry.changedByName ??
                (entry.changedByUserId !== null
                  ? `User #${entry.changedByUserId}`
                  : 'Authorized Staff')}
            </Text>
            <Text className="mt-0.5 text-xs text-slate-500">
              {formatTimestamp(entry.effectedAt)}
            </Text>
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
      <Text className="mb-1.5 mt-3.5 text-xs font-extrabold uppercase tracking-wide text-cobalt">
        Team Deployment & Field Notes
      </Text>
      {entries.map((entry) => (
        <View
          className="mt-2 rounded-lg border border-sky-100 border-l-4 border-l-sky-600 bg-white px-3 py-2.5"
          key={entry.historyId}
        >
          <Text className="text-sm font-bold text-slate-800">
            {entry.previousStatus
              ? `${entry.previousStatus} -> ${entry.statusName}`
              : `Initial: ${entry.statusName}`}
          </Text>
          {entry.notes ? (
            <Text className="mt-1.5 text-sm leading-5 text-slate-700">{entry.notes}</Text>
          ) : null}
          <Text className="mt-1 text-xs text-slate-500">
            By: {entry.changedByName ?? 'Responder'} | {formatTimestamp(entry.changedAt)}
          </Text>
        </View>
      ))}
    </>
  );
}
