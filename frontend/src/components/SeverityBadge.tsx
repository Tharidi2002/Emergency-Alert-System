// A small coloured label that shows how serious something is.

import { Text, View } from 'react-native';

// Red for High, amber for Medium, and grey for anything else.
function colour(severity: string): string {
  if (severity === 'High') return 'bg-red-600';
  if (severity === 'Medium') return 'bg-amber-700';
  return 'bg-slate-600';
}

export function SeverityBadge({ severity }: { severity: string }): React.JSX.Element {
  return (
    <View className={`rounded-full px-3 py-1 ${colour(severity)}`}>
      <Text className="text-xs font-bold text-white">{severity}</Text>
    </View>
  );
}
