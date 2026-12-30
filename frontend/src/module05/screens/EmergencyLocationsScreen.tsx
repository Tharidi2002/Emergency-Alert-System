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
    // Issue: The first-record implementation omitted other emergency locations.
    /*
    const first = markers[0];
    if (!first) return '';
    const delta = 0.06;
    return `https://www.openstreetmap.org/export/embed.html?bbox=...`;
    */
    // Issue: The old embed calculated its bounding box and marker only from the first record.
    // This fix includes all emergency coordinates in the bounding box.
    if (markers.length === 0) return '';
    const latitudes = markers.map((marker) => marker.latitude);
    const longitudes = markers.map((marker) => marker.longitude);
    const south = Math.min(...latitudes) - 0.06;
    const west = Math.min(...longitudes) - 0.06;
    const north = Math.max(...latitudes) + 0.06;
    const east = Math.max(...longitudes) + 0.06;
    const markerParameters = markers
      .map((marker) => `marker=${marker.latitude}%2C${marker.longitude}`)
      .join('&');
    return `https://www.openstreetmap.org/export/embed.html?bbox=${west}%2C${south}%2C${east}%2C${north}&layer=mapnik&${markerParameters}`;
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
