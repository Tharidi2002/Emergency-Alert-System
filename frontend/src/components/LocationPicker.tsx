// The location part of a form: a map button, plus two boxes that fill in by themselves.

import * as Location from 'expo-location';
import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { LocationMap, type MapPoint } from './LocationMap';
import { MessageBox } from './MessageBox';

interface LocationPickerProps {
  latitude: string;
  longitude: string;
  onChange: (latitude: string, longitude: string) => void;
}

const inputStyle = 'rounded-lg border border-slate-400 bg-white p-3 text-base text-navy';

// Reads the two boxes. Returns null if they are not a real place yet.
function readPoint(latitude: string, longitude: string): MapPoint | null {
  if (latitude.trim() === '' || longitude.trim() === '') return null;
  const point = { latitude: Number(latitude), longitude: Number(longitude) };
  const isReal = Math.abs(point.latitude) <= 90 && Math.abs(point.longitude) <= 180;
  return isReal ? point : null;
}

export function LocationPicker({
  latitude,
  longitude,
  onChange,
}: LocationPickerProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState<MapPoint | null>(null); // Where the map opens
  const [chosen, setChosen] = useState<MapPoint | null>(null); // Where the pin is now
  const [finding, setFinding] = useState(false);
  const [warning, setWarning] = useState('');

  function openMap(): void {
    const point = readPoint(latitude, longitude);
    setStart(point);
    setChosen(point);
    setOpen(true);
  }

  async function goToMyLocation(): Promise<void> {
    setFinding(true);
    try {
      // We must ask for permission before reading the location.
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setWarning('Location permission was not given. Please tap the place on the map.');
        return;
      }
      const { coords } = await Location.getCurrentPositionAsync();
      const point = { latitude: coords.latitude, longitude: coords.longitude };
      setStart(point);
      setChosen(point);
    } catch {
      setWarning('Could not find your location. Please tap the place on the map.');
    } finally {
      setFinding(false);
    }
  }

  function confirm(): void {
    if (!chosen) {
      setWarning('Please tap the place on the map first.');
      return;
    }
    // Six decimals is about 10 cm on the ground.
    onChange(chosen.latitude.toFixed(6), chosen.longitude.toFixed(6));
    setOpen(false);
  }

  return (
    <View>
      <Pressable
        role="button"
        onPress={openMap}
        className="items-center rounded-lg border border-navy bg-white p-3"
      >
        <Text className="font-semibold text-navy">Choose on the map</Text>
      </Pressable>

      {/* Filled in by the map, but typing must always be possible too (BR-14) */}
      <View className="mt-3 flex-row gap-3">
        <TextInput
          accessibilityLabel="Latitude"
          className={`${inputStyle} min-w-0 flex-1`}
          value={latitude}
          onChangeText={(text) => onChange(text, longitude)}
          placeholder="Latitude"
          placeholderTextColor="#64748B"
        />
        <TextInput
          accessibilityLabel="Longitude"
          className={`${inputStyle} min-w-0 flex-1`}
          value={longitude}
          onChangeText={(text) => onChange(latitude, text)}
          placeholder="Longitude"
          placeholderTextColor="#64748B"
        />
      </View>

      {open && (
        <Modal visible animationType="fade" onRequestClose={() => setOpen(false)}>
          <View className="flex-1 bg-white">
            <View className="flex-row items-center gap-4 bg-navy p-4">
              <Pressable
                role="button"
                onPress={() => setOpen(false)}
                className="rounded-lg border border-white px-4 py-2"
              >
                <Text className="font-bold text-white">← Back</Text>
              </Pressable>
              <Text className="flex-1 text-base font-bold text-white">
                Tap the place on the map
              </Text>
            </View>

            <View className="min-h-0 flex-1">
              <LocationMap
                start={start}
                onChoose={setChosen}
                onError={() =>
                  setWarning('The map could not load. Check your internet, or type the location.')
                }
              />
            </View>

            <View className="flex-row gap-3 border-t border-slate-200 p-4">
              <Pressable
                role="button"
                disabled={finding}
                onPress={goToMyLocation}
                className="flex-1 items-center justify-center rounded-lg border border-navy p-3"
              >
                {finding ? (
                  <ActivityIndicator color="#0A2540" />
                ) : (
                  <Text className="text-center font-bold text-navy">Use my location</Text>
                )}
              </Pressable>
              <Pressable
                role="button"
                onPress={confirm}
                className="flex-1 items-center justify-center rounded-lg bg-brand p-3"
              >
                <Text className="text-center font-bold text-navy">Confirm location</Text>
              </Pressable>
            </View>
          </View>

          <MessageBox
            type="error"
            title="Please check"
            messages={warning ? [warning] : []}
            onClose={() => setWarning('')}
          />
        </Modal>
      )}
    </View>
  );
}
