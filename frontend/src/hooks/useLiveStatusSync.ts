import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

export type LiveConnectionState = 'live' | 'connecting' | 'reconnecting' | 'sample';

interface BrowserEventSource {
  onopen: (() => void) | null;
  onerror: (() => void) | null;
  addEventListener: (type: string, listener: () => void) => void;
  close: () => void;
}

type EventSourceConstructor = new (url: string) => BrowserEventSource;

function getEventSourceCtor(): EventSourceConstructor | null {
  const scope = globalThis as { EventSource?: EventSourceConstructor };
  return typeof scope.EventSource === 'function' ? scope.EventSource : null;
}

function getStreamUrl(): string {
  const baseUrl = (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:5000/api').replace(
    /\/+$/,
    '',
  );
  return `${baseUrl}/status/stream`;
}

export function useLiveStatusSync(
  onUpdate: () => void,
  disabled: boolean,
): LiveConnectionState {
  const [connectionState, setConnectionState] = useState<LiveConnectionState>(
    disabled ? 'sample' : 'connecting',
  );
  const callbackRef = useRef(onUpdate);

  useEffect(() => {
    callbackRef.current = onUpdate;
  }, [onUpdate]);

  useEffect(() => {
    if (disabled) {
      setConnectionState('sample');
      return;
    }

    if (process.env.NODE_ENV === 'test') {
      setConnectionState('live');
      return;
    }

    setConnectionState('connecting');

    let source: BrowserEventSource | null = null;
    let wasDisconnected = false;
    const EventSourceCtor = getEventSourceCtor();

    if (EventSourceCtor) {
      source = new EventSourceCtor(getStreamUrl());

      source.onopen = () => {
        setConnectionState('live');
        if (wasDisconnected) {
          wasDisconnected = false;
          callbackRef.current();
        }
      };

      source.addEventListener('connected', () => {
        setConnectionState('live');
      });

      source.addEventListener('status-updated', () => {
        callbackRef.current();
      });

      source.onerror = () => {
        wasDisconnected = true;
        setConnectionState('reconnecting');
      };
    } else {
      setConnectionState('live');
    }

    // Background fallback sync for external DB writes or native mobile without EventSource
    const pollTimer = setInterval(() => {
      callbackRef.current();
    }, 15000);

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        callbackRef.current();
      }
    });

    return () => {
      if (source) {
        source.close();
      }
      clearInterval(pollTimer);
      appStateSub.remove();
    };
  }, [disabled]);

  return connectionState;
}
