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
    // Issue: The first-record implementation omitted other team locations.
    /*
    const first = locations[0];
    if (!first) return '';
    const delta = 0.04;
    return `https://www.openstreetmap.org/export/embed.html?bbox=...`;
    */
    // Issue: The old team-location embed used only the first team record.
    // This fix creates a bounding box and marker parameters for every team location.
    if (locations.length === 0) return '';
    const latitudes = locations.map((location) => location.latitude);
    const longitudes = locations.map((location) => location.longitude);
    const south = Math.min(...latitudes) - 0.04;
    const west = Math.min(...longitudes) - 0.04;
    const north = Math.max(...latitudes) + 0.04;
    const east = Math.max(...longitudes) + 0.04;
    const markerParameters = locations
      .map((location) => `marker=${location.latitude}%2C${location.longitude}`)
      .join('&');
    return `https://www.openstreetmap.org/export/embed.html?bbox=${west}%2C${south}%2C${east}%2C${north}&layer=mapnik&${markerParameters}`;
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
