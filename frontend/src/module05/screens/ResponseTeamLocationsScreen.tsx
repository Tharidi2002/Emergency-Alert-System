import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { getResponseTeamLocations, type ResponseTeamLocation } from '../services/location';

interface ResponseTeamLocationsScreenProps {
  onBack: () => void;
}

export default function ResponseTeamLocationsScreen({ onBack }: ResponseTeamLocationsScreenProps): React.JSX.Element {
  const [locations, setLocations] = useState<ResponseTeamLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    void getResponseTeamLocations()
      .then(setLocations)
      .catch(() => setError('Unable to load response team locations.'))
      .finally(() => setLoading(false));
  }, []);

  const mapUrl = useMemo(() => {
    const first = locations[0];
    if (!first) return '';
    const delta = 0.04;
    return `https://www.openstreetmap.org/export/embed.html?bbox=${first.longitude - delta}%2C${first.latitude - delta}%2C${first.longitude + delta}%2C${first.latitude + delta}&layer=mapnik&marker=${first.latitude}%2C${first.longitude}`;
  }, [locations]);

  return (
    <ScrollView className="flex-1 bg-slate-50" contentContainerStyle={{ padding: 20 }}>
      <View className="mx-auto w-full max-w-3xl">
        <Pressable onPress={onBack}><Text className="font-semibold text-dmeas-orange">Back to dashboard</Text></Pressable>
        <Text className="mt-4 text-3xl font-extrabold text-dmeas-navy">Response team locations</Text>
        <Text className="mt-2 text-sm text-slate-500">Locations are limited to your authority and marked outdated after five minutes.</Text>

        {loading && <ActivityIndicator className="mt-6" />}
        {!!error && <Text className="mt-6 text-red-600">{error}</Text>}
        {!loading && !error && locations.length === 0 && (
          <Text className="mt-6 rounded-2xl bg-white p-5 text-slate-500">No shared response team locations are currently available.</Text>
        )}

        {!!mapUrl && (
          <View className="mt-6 h-64 overflow-hidden rounded-2xl border border-slate-200">
            {React.createElement('iframe', { title: 'Response team locations map', src: mapUrl, style: { width: '100%', height: '100%', border: 0 } })}
          </View>
        )}

        {locations.map((location) => (
          <View key={location.teamId} className="mt-3 rounded-2xl bg-white p-4">
            <Text className="font-bold text-dmeas-navy">{location.teamUsername}</Text>
            <Text className="mt-1 text-sm text-slate-600">{location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}</Text>
            <Text className={`mt-2 text-sm font-semibold ${location.isOutdated ? 'text-red-600' : 'text-green-700'}`}>
              {location.isOutdated ? 'Outdated' : 'Available'} · Last update: {new Date(location.lastUpdatedAt).toLocaleString()}
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
