import { Text, View } from 'react-native';
import type { LiveConnectionState } from '../../hooks/useLiveStatusSync';

interface LiveStatusBadgeProps {
  state: LiveConnectionState;
}

const BADGE_STYLE: Record<
  LiveConnectionState,
  { box: string; dot: string; text: string; label: string }
> = {
  live: {
    box: 'border-green-200 bg-green-50',
    dot: 'bg-green-500',
    text: 'text-green-700',
    label: 'Live Sync',
  },
  polling: {
    box: 'border-sky-200 bg-sky-50',
    dot: 'bg-sky-500',
    text: 'text-sky-700',
    label: 'Auto-Sync',
  },
  connecting: {
    box: 'border-amber-200 bg-amber-50',
    dot: 'bg-amber-500',
    text: 'text-amber-700',
    label: 'Connecting...',
  },
  reconnecting: {
    box: 'border-red-200 bg-red-50',
    dot: 'bg-red-500',
    text: 'text-red-700',
    label: 'Reconnecting...',
  },
  sample: {
    box: 'border-slate-200 bg-slate-100',
    dot: 'bg-slate-400',
    text: 'text-slate-600',
    label: 'Sample Mode',
  },
};

export function LiveStatusBadge({ state }: LiveStatusBadgeProps): React.JSX.Element {
  const style = BADGE_STYLE[state];

  return (
    <View className={`flex-row items-center gap-2 rounded-full border px-3 py-1.5 ${style.box}`}>
      <View className={`h-2 w-2 rounded-full ${style.dot}`} />
      <Text className={`text-xs font-bold ${style.text}`}>{style.label}</Text>
    </View>
  );
}
