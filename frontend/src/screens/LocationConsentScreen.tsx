import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, Text, TextInput, View } from 'react-native';
import * as Location from 'expo-location';

interface LocationConsentScreenProps {
  onComplete: (
    consentGranted: boolean,
    location?: { latitude: number; longitude: number; accuracyMeters?: number; source: 'GPS' | 'Manual' },
  ) => Promise<void>;
  loading?: boolean;
  error?: string;
}

export default function LocationConsentScreen({
  onComplete,
  loading = false,
  error = '',
}: LocationConsentScreenProps): React.JSX.Element {
  const [latitude, setLatitude] = useState('6.9271');
  const [longitude, setLongitude] = useState('79.8612');
  const [permissionError, setPermissionError] = useState('');

  const mapUrl = useMemo(() => {
    const lat = Number(latitude) || 6.9271;
    const lon = Number(longitude) || 79.8612;
    const delta = 0.04;
    return `https://www.openstreetmap.org/export/embed.html?bbox=${lon - delta}%2C${lat - delta}%2C${lon + delta}%2C${lat + delta}&layer=mapnik&marker=${lat}%2C${lon}`;
  }, [latitude, longitude]);

  const useCurrentLocation = async () => {
    setPermissionError('');
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== 'granted') {
      setPermissionError('Location permission was not granted. You can pin the location manually below.');
      return;
    }
    const current = await Location.getCurrentPositionAsync({});
    await onComplete(true, {
      latitude: current.coords.latitude,
      longitude: current.coords.longitude,
      accuracyMeters: current.coords.accuracy ?? undefined,
      source: 'GPS',
    });
  };

  const saveManualLocation = async () => {
    const lat = Number(latitude);
    const lon = Number(longitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      setPermissionError('Enter a valid latitude and longitude.');
      return;
    }
    await onComplete(true, { latitude: lat, longitude: lon, source: 'Manual' });
  };

  return (
    <View className="flex-1 bg-dmeas-navy px-5 py-10">
      <View className="mx-auto w-full max-w-2xl rounded-3xl bg-white p-6">
        <Text className="text-2xl font-bold text-dmeas-navy">Allow location tracking</Text>
        <Text className="mt-2 text-sm leading-5 text-slate-500">
          DMEAS uses your location to provide nearby emergency information and improve incident response.
          You can deny this and choose a location manually.
        </Text>

        {Platform.OS === 'web' ? (
          <View className="mt-5 h-52 overflow-hidden rounded-2xl border border-slate-200">
            {React.createElement('iframe', {
              title: 'OpenStreetMap location picker',
              src: mapUrl,
              style: { width: '100%', height: '100%', border: 0 },
            })}
          </View>
        ) : (
          <Pressable
            onPress={() => Linking.openURL(mapUrl.replace('/export/embed.html', ''))}
            className="mt-5 rounded-2xl bg-slate-100 p-4"
          >
            <Text className="font-semibold text-dmeas-navy">Open OpenStreetMap</Text>
            <Text className="mt-1 text-sm text-slate-500">Use the map to confirm your approximate location.</Text>
          </Pressable>
        )}

        <Pressable
          onPress={useCurrentLocation}
          disabled={loading}
          className="mt-5 h-14 items-center justify-center rounded-xl bg-dmeas-cyan"
        >
          {loading ? <ActivityIndicator color="white" /> : <Text className="font-bold text-white">Use my current location</Text>}
        </Pressable>

        <Text className="mt-5 text-sm font-semibold text-dmeas-navy">Or pin manually</Text>
        <View className="mt-2 flex-row gap-3">
          <TextInput value={latitude} onChangeText={setLatitude} keyboardType="numbers-and-punctuation" placeholder="Latitude" className="h-12 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3" />
          <TextInput value={longitude} onChangeText={setLongitude} keyboardType="numbers-and-punctuation" placeholder="Longitude" className="h-12 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3" />
        </View>
        <Pressable onPress={saveManualLocation} disabled={loading} className="mt-3 h-12 items-center justify-center rounded-xl border border-dmeas-orange">
          <Text className="font-bold text-dmeas-orange">Save pinned location</Text>
        </Pressable>
        <Pressable onPress={() => onComplete(false)} disabled={loading} className="mt-4 items-center">
          <Text className="text-sm font-semibold text-slate-500">Not now — continue without tracking</Text>
        </Pressable>

        {!!(permissionError || error) && <Text className="mt-4 text-sm text-red-600">{permissionError || error}</Text>}
      </View>
    </View>
  );
}
