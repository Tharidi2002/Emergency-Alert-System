import React, { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';

interface LocationMapPickerProps {
  latitude: number;
  longitude: number;
  onChange: (latitude: number, longitude: number) => void;
}

export default function LocationMapPicker({ latitude, longitude, onChange }: LocationMapPickerProps): React.JSX.Element {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const mapDocument = useMemo(() => `<!doctype html>
<html><head>
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>html,body,#map{height:100%;margin:0} .leaflet-control-attribution{font-size:9px}</style>
</head><body><div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
  const initial = [${latitude}, ${longitude}];
  const map = L.map('map').setView(initial, 13);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
  const marker = L.marker(initial, { draggable: true }).addTo(map);
  const send = (point) => window.parent.postMessage({ type: 'dmeas-location-pin', latitude: point.lat, longitude: point.lng }, '*');
  map.on('click', (event) => { marker.setLatLng(event.latlng); send(event.latlng); });
  marker.on('dragend', () => send(marker.getLatLng()));
</script></body></html>`, [latitude, longitude]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent<{ type?: string; latitude?: number; longitude?: number }>) => {
      // Issue: The iframe listener accepted messages from every window and did not validate coordinates.
      // This fix verifies the source window and rejects non-finite or out-of-range coordinates.
      if (event.data?.type !== 'dmeas-location-pin') return;
      /*
      if (typeof event.data.latitude === 'number' && typeof event.data.longitude === 'number') {
        onChange(event.data.latitude, event.data.longitude);
      }
      */
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      const nextLatitude = event.data.latitude;
      const nextLongitude = event.data.longitude;
      if (
        typeof nextLatitude !== 'number' ||
        typeof nextLongitude !== 'number' ||
        !Number.isFinite(nextLatitude) ||
        !Number.isFinite(nextLongitude) ||
        nextLatitude < -90 ||
        nextLatitude > 90 ||
        nextLongitude < -180 ||
        nextLongitude > 180
      ) return;
      onChange(nextLatitude, nextLongitude);
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onChange]);

  return (
    <View className="mt-5 h-64 overflow-hidden rounded-2xl border border-slate-200">
      {React.createElement('iframe', {
        ref: iframeRef,
        title: 'Interactive OpenStreetMap location picker',
        srcDoc: mapDocument,
        style: { width: '100%', height: '100%', border: 0 },
      })}
    </View>
  );
}
