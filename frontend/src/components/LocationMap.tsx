// An OpenStreetMap map where the user taps to choose a place.
// Leaflet draws the map inside a small web page, so it works on web and mobile.

import { useEffect, useMemo, useRef } from 'react';
import { Platform } from 'react-native';
import { WebView } from 'react-native-webview';

export interface MapPoint {
  latitude: number;
  longitude: number;
}

interface LocationMapProps {
  start: MapPoint | null; // Where the pin is at first. null means no pin yet
  onChoose: (point: MapPoint) => void;
  onError: () => void;
}

// The small web page that shows the map.
function buildPage(start: MapPoint | null): string {
  // Without a pin, the map shows the whole of Sri Lanka.
  const center = start ? [start.latitude, start.longitude] : [7.8731, 80.7718];
  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
    integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="" />
  <style>html, body, #map { height: 100%; margin: 0; } #map { cursor: crosshair; }</style>
</head>
<body>
  <div id="map"></div>
  <script>
    // Sends a message from this page to our app.
    function send(message) {
      var text = JSON.stringify(message);
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(text);
      else window.parent.postMessage(text, '*');
    }
  </script>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
    integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin=""
    onerror="send({ error: true })"></script>
  <script>
    var map = L.map('map').setView(${JSON.stringify(center)}, ${start ? 16 : 7});
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      // OpenStreetMap's rules: show its name, and say which site is asking.
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors',
      referrerPolicy: 'strict-origin-when-cross-origin',
    }).addTo(map);

    var pin = null;
    function movePin(place) {
      if (pin) pin.setLatLng(place);
      else pin = L.circleMarker(place, {
        radius: 11, color: '#0A2540', weight: 3, fillColor: '#FE7004', fillOpacity: 1,
      }).addTo(map);
    }
    if (${start !== null}) movePin(${JSON.stringify(center)});

    map.on('click', function (event) {
      var place = event.latlng.wrap();
      movePin(event.latlng);
      send({ latitude: place.lat, longitude: place.lng });
    });
  </script>
</body>
</html>`;
}

export function LocationMap({ start, onChoose, onError }: LocationMapProps): React.JSX.Element {
  const frame = useRef<HTMLIFrameElement>(null);
  const page = useMemo(() => buildPage(start), [start]);

  // Listens to the map on the web. On mobile, WebView does this with onMessage.
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    function receive(event: MessageEvent): void {
      // Ignore messages that did not come from our own map.
      if (event.source === frame.current?.contentWindow) readMessage(String(event.data));
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  });

  function readMessage(text: string): void {
    const message = JSON.parse(text) as Partial<MapPoint> & { error?: boolean };
    if (message.error) onError();
    else if (message.latitude !== undefined && message.longitude !== undefined) {
      onChoose({ latitude: message.latitude, longitude: message.longitude });
    }
  }

  // These two do not support NativeWind, so they use a normal style.
  if (Platform.OS === 'web') {
    return (
      <iframe
        ref={frame}
        title="Map"
        srcDoc={page}
        style={{ border: 'none', width: '100%', height: '100%' }}
      />
    );
  }
  return (
    <WebView
      source={{ html: page, baseUrl: 'https://dmeas.local' }}
      onMessage={(event) => readMessage(event.nativeEvent.data)}
      style={{ flex: 1 }}
    />
  );
}
