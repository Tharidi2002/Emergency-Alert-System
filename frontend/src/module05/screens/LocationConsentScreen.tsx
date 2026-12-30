import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import * as Location from 'expo-location';
import { getLocationConsent } from '../services/location';
import LocationMapPicker from './LocationMapPicker';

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

  useEffect(() => {
    let active = true;
    void getLocationConsent()
      .then((savedLocation) => {
        if (!active || !savedLocation || savedLocation.latitude === null || savedLocation.longitude === null) return;
        setLatitude(savedLocation.latitude.toFixed(6));
        setLongitude(savedLocation.longitude.toFixed(6));
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  const setMapLocation = (nextLatitude: number, nextLongitude: number) => {
    setLatitude(nextLatitude.toFixed(6));
    setLongitude(nextLongitude.toFixed(6));
  };

  const useCurrentLocation = async () => {
    setPermissionError('');
    try {
      const servicesEnabled = await Location.hasServicesEnabledAsync();
      if (!servicesEnabled) {
        setPermissionError('Location services are disabled. Enable them in your phone settings, or pin your location manually.');
        return;
      }
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setPermissionError('Location permission was not granted. You can pin the location manually below.');
        return;
      }
      const current = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
        mayShowUserSettingsDialog: true,
      });
      await onComplete(true, {
        latitude: current.coords.latitude,
        longitude: current.coords.longitude,
        accuracyMeters: current.coords.accuracy ?? undefined,
        source: 'GPS',
      });
    } catch {
      setPermissionError('Current location is unavailable. Enable phone location services, check the app permission, or pin your location manually.');
    }
  };

  const saveManualLocation = async () => {
    // Issue: Number("") and Number(" ") become zero, and valid zero coordinates were
    // also at risk of a fallback check. This fix validates trimmed values before conversion.
    /*
    const lat = Number(latitude);
    const lon = Number(longitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      setPermissionError('Enter a valid latitude and longitude.');
      return;
    }
    await onComplete(false, { latitude: lat, longitude: lon, source: 'Manual' });
    */
    const latText = latitude.trim();
    const lonText = longitude.trim();
    if (!latText || !lonText) {
      setPermissionError('Enter a valid latitude and longitude.');
      return;
    }
    const lat = Number(latText);
    const lon = Number(lonText);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      setPermissionError('Enter a valid latitude and longitude.');
      return;
    }
    await onComplete(false, { latitude: lat, longitude: lon, source: 'Manual' });
  };

  return (
    <View className="flex-1 bg-dmeas-navy px-5 py-10">
      <View className="mx-auto w-full max-w-2xl rounded-3xl bg-white p-6">
        <Text className="text-2xl font-bold text-dmeas-navy">Allow location tracking</Text>
        <Text className="mt-2 text-sm leading-5 text-slate-500">
          DMEAS uses your location to provide nearby emergency information and improve incident response.
          You can deny this and choose a location manually.
        </Text>

        <LocationMapPicker
          // Issue: The previous || expression replaces valid zero coordinates with defaults.
          // The fix validates blank input explicitly and preserves latitude/longitude zero.
          latitude={latitude.trim() ? Number(latitude) : 6.9271}
          longitude={longitude.trim() ? Number(longitude) : 79.8612}
          onChange={setMapLocation}
        />
        <Text className="mt-2 text-sm text-slate-500">Tap the map or drag the pin to choose a location.</Text>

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
