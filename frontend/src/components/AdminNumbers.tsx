// The two numbers at the top of the administrator's dashboard.

import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { getDisasters, getNewIncidents } from '../services/incidentApi';

const CHECK_EVERY = 15000; // 15 seconds, the same as the bell

function NumberBox({ label, value }: { label: string; value: number | null }): React.JSX.Element {
  return (
    <View className="flex-1 rounded-2xl bg-white/10 p-4">
      {/* A dash means the number is not loaded yet */}
      <Text className="text-3xl font-extrabold text-white">{value ?? '–'}</Text>
      <Text className="mt-1 text-sm text-slate-200">{label}</Text>
    </View>
  );
}

export function AdminNumbers(): React.JSX.Element {
  const [waiting, setWaiting] = useState<number | null>(null);
  const [disasters, setDisasters] = useState<number | null>(null);

  useEffect(() => {
    let active = true;

    async function load(): Promise<void> {
      try {
        const [reports, list] = await Promise.all([getNewIncidents(), getDisasters()]);
        if (!active) return;
        setWaiting(reports.length);
        setDisasters(list.length);
      } catch {
        // Keep the old numbers. It tries again by itself.
      }
    }

    load();
    const timer = setInterval(load, CHECK_EVERY);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <View className="mt-5 flex-row gap-3">
      <NumberBox label="Reports waiting" value={waiting} />
      <NumberBox label="Disasters recorded" value={disasters} />
    </View>
  );
}
