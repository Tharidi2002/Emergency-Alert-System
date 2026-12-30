import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import MapView, { Marker, type Region } from 'react-native-maps';

interface LocationMapPickerProps {
  latitude: number;
  longitude: number;
  onChange: (latitude: number, longitude: number) => void;
}

export default function LocationMapPicker({ latitude, longitude, onChange }: LocationMapPickerProps): React.JSX.Element {
  const [region, setRegion] = useState<Region>({
    latitude,
    longitude,
    latitudeDelta: 0.04,
    longitudeDelta: 0.04,
  });

  useEffect(() => {
    setRegion((current) => ({ ...current, latitude, longitude }));
  }, [latitude, longitude]);

  const handleCoordinateChange = (point: { latitude: number; longitude: number }) => {
    onChange(point.latitude, point.longitude);
  };

  return (
    <View className="mt-5 h-64 overflow-hidden rounded-2xl border border-slate-200">
      <MapView
        style={{ width: '100%', height: '100%' }}
        // Issue: initialRegion does not recenter an existing native map when text inputs change.
        // A controlled region makes coordinate updates visible to react-native-maps.
        // Original prop: initialRegion={region}
        region={region}
        onRegionChangeComplete={setRegion}
        onPress={(event) => handleCoordinateChange(event.nativeEvent.coordinate)}
        showsUserLocation
        showsMyLocationButton
      >
        <Marker
          coordinate={{ latitude, longitude }}
          draggable
          onDragEnd={(event) => handleCoordinateChange(event.nativeEvent.coordinate)}
        />
      </MapView>
    </View>
  );
}
