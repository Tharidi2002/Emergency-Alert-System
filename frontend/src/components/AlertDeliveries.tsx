// Shows the admin who was sent the alert of a disaster, and which ones failed (US-AN-003).

import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { getAlertDeliveries, type AlertDelivery } from '../services/alertApi';

interface AlertDeliveriesProps {
  disasterId: number;
  onError: (message: string) => void;
}

function NumberBox({ label, value }: { label: string; value: number }): React.JSX.Element {
  return (
    <View className="flex-1 rounded-lg bg-slate-100 p-3">
      <Text className="text-2xl font-extrabold text-navy">{value}</Text>
      <Text className="text-xs text-slate-600">{label}</Text>
    </View>
  );
}

export function AlertDeliveries({ disasterId, onError }: AlertDeliveriesProps): React.JSX.Element {
  // null means the list is not loaded yet.
  const [deliveries, setDeliveries] = useState<AlertDelivery[] | null>(null);
  const [refreshCount, setRefreshCount] = useState(0); // Changing this loads the list again

  useEffect(() => {
    let active = true;
    getAlertDeliveries(disasterId)
      .then((list) => active && setDeliveries(list))
      .catch(() => active && onError('Could not load who got the alert. Please try again.'));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onError is new on every render
  }, [disasterId, refreshCount]);

  const list = deliveries ?? [];

  return (
    <View className="mt-4 rounded-xl border border-slate-200 bg-white p-5">
      <View className="flex-row items-center justify-between gap-3">
        <Text className="flex-1 text-lg font-bold text-navy">Alert delivery</Text>
        <Pressable
          role="button"
          accessibilityLabel="Refresh alert delivery"
          onPress={() => setRefreshCount(refreshCount + 1)}
          className="rounded-lg bg-navy px-3 py-2"
        >
          <Text className="text-xs font-bold text-white">Refresh</Text>
        </Pressable>
      </View>

      {deliveries?.length === 0 && (
        <Text className="mt-3 text-sm text-slate-600">
          No alert was sent to anyone for this disaster.
        </Text>
      )}

      {list.length > 0 && (
        <View className="mt-3 flex-row gap-3">
          <NumberBox label="People nearby" value={list.length} />
          <NumberBox label="Push failed" value={list.filter(({ sent }) => !sent).length} />
          <NumberBox label="Read in the app" value={list.filter(({ read }) => read).length} />
        </View>
      )}

      {/* One row for each person */}
      {list.map((delivery) => (
        <View key={delivery.userId} className="mt-3 border-t border-slate-200 pt-3">
          <View className="flex-row flex-wrap items-center gap-2">
            <Text className="flex-1 text-sm font-bold text-navy">{delivery.username}</Text>
            {delivery.read && (
              <Text className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">
                Read in the app
              </Text>
            )}
            <Text
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                delivery.sent ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'
              }`}
            >
              {delivery.sent ? 'Push sent' : 'Push failed'}
            </Text>
          </View>
          <Text className="mt-1 text-xs text-slate-600">
            {new Date(delivery.triedAt).toLocaleString()}
            {delivery.reason ? ` | ${delivery.reason}` : ''}
          </Text>
        </View>
      ))}
    </View>
  );
}
