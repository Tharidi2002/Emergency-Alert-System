import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import {
  getEmergencyLocations,
  type EmergencyLocationMarker,
  type EmergencyRoute,
} from '../services/location';

interface EmergencyLocationsScreenProps {
  onBack: () => void;
}

export default function EmergencyLocationsScreen({
  onBack,
}: EmergencyLocationsScreenProps): React.JSX.Element {
  const [markers, setMarkers] = useState<EmergencyLocationMarker[]>([]);
  const [routes, setRoutes] = useState<EmergencyRoute[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    void getEmergencyLocations()
      .then((data) => {
        setMarkers(data.markers);
        setRoutes(data.routes);
      })
      .catch(() => setError('Unable to load emergency locations.'))
      .finally(() => setLoading(false));
  }, []);

  const mapUrl = useMemo(() => {
    const first = markers[0];
    if (!first) return '';
    const delta = 0.06;
    return `https://www.openstreetmap.org/export/embed.html?bbox=${first.longitude - delta}%2C${first.latitude - delta}%2C${first.longitude + delta}%2C${first.latitude + delta}&layer=mapnik&marker=${first.latitude}%2C${first.longitude}`;
  }, [markers]);

  return (
    <ScrollView className="flex-1 bg-slate-50" contentContainerStyle={{ padding: 20 }}>
      <View className="mx-auto w-full max-w-3xl">
        <Pressable onPress={onBack}>
          <Text className="font-semibold text-dmeas-orange">Back to dashboard</Text>
        </Pressable>
        <Text className="mt-4 text-3xl font-extrabold text-dmeas-navy">Emergency locations</Text>
        <Text className="mt-2 text-sm text-slate-500">
          Latest shelters, hospitals, safe points, and available evacuation routes.
        </Text>
        {loading && <ActivityIndicator className="mt-6" />}
        {!!error && <Text className="mt-6 text-red-600">{error}</Text>}
        {!!mapUrl && (
          <View className="mt-6 h-64 overflow-hidden rounded-2xl border border-slate-200">
            {React.createElement('iframe', {
              title: 'Emergency locations map',
              src: mapUrl,
              style: { width: '100%', height: '100%', border: 0 },
            })}
          </View>
        )}
        {!loading && !error && markers.length === 0 && routes.length === 0 && (
          <Text className="mt-6 rounded-2xl bg-white p-5 text-slate-500">
            No emergency locations or routes are currently available.
          </Text>
        )}
        {markers.map((marker) => (
          <View key={marker.markerId} className="mt-3 rounded-2xl bg-white p-4">
            <Text className="font-bold text-dmeas-navy">{marker.name}</Text>
            <Text className="mt-1 text-xs font-semibold uppercase text-dmeas-orange">
              {marker.type.replaceAll('_', ' ')}
            </Text>
            {!!marker.description && (
              <Text className="mt-1 text-sm text-slate-600">{marker.description}</Text>
            )}
            <Text className="mt-2 text-xs text-slate-500">
              {marker.latitude.toFixed(5)}, {marker.longitude.toFixed(5)} · Updated{' '}
              {new Date(marker.updatedAt).toLocaleString()}
            </Text>
          </View>
        ))}
        {routes.map((route) => (
          <View
            key={route.routeId}
            className="mt-3 rounded-2xl border border-green-200 bg-green-50 p-4"
          >
            <Text className="font-bold text-green-800">Evacuation route: {route.name}</Text>
            <Text className="mt-1 text-xs text-green-700">
              {route.coordinates.length} route points · Updated{' '}
              {new Date(route.updatedAt).toLocaleString()}
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
