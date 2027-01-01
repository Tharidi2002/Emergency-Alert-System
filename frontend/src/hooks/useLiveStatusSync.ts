import axios from 'axios';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { requestStatusStreamTicket } from '../services/api';

export type LiveConnectionState = 'live' | 'polling' | 'connecting' | 'reconnecting' | 'sample';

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

function getStreamUrl(ticket: string): string {
  const baseUrl = (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:5000/api').replace(
    /\/+$/,
    '',
  );
  return `${baseUrl}/status/stream?ticket=${encodeURIComponent(ticket)}`;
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

    const EventSourceCtor = getEventSourceCtor();
    let cancelled = false;
    let source: BrowserEventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let wasDisconnected = false;
    let retryAttempt = 0;

    const clearReconnectTimer = () => {
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const scheduleReconnect = () => {
      if (cancelled) {
        return;
      }
      clearReconnectTimer();
      const delayMs = Math.min(15000, 2000 * 2 ** retryAttempt);
      retryAttempt = Math.min(retryAttempt + 1, 4);
      reconnectTimer = setTimeout(() => {
        void connect();
      }, delayMs);
    };

    const connect = async () => {
      if (cancelled || !EventSourceCtor) {
        return;
      }

      if (source) {
        source.close();
        source = null;
      }

      try {
        const { ticket } = await requestStatusStreamTicket();
        if (cancelled) {
          return;
        }

        const nextSource = new EventSourceCtor(getStreamUrl(ticket));
        source = nextSource;

        nextSource.onopen = () => {
          if (cancelled) {
            return;
          }
          retryAttempt = 0;
          setConnectionState('live');
          if (wasDisconnected) {
            wasDisconnected = false;
            callbackRef.current();
          }
        };

        nextSource.addEventListener('connected', () => {
          if (!cancelled) {
            retryAttempt = 0;
            setConnectionState('live');
          }
        });

        nextSource.addEventListener('status-updated', () => {
          if (!cancelled) {
            callbackRef.current();
          }
        });

        nextSource.onerror = () => {
          if (cancelled) {
            return;
          }
          // Close immediately so EventSource does not retry a spent single-use ticket
          nextSource.close();
          if (source === nextSource) {
            source = null;
          }
          wasDisconnected = true;
          setConnectionState('reconnecting');
          scheduleReconnect();
        };
      } catch (error) {
        if (cancelled) {
          return;
        }
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          setConnectionState('reconnecting');
          return;
        }
        wasDisconnected = true;
        setConnectionState('polling');
        scheduleReconnect();
      }
    };

    if (EventSourceCtor) {
      setConnectionState('connecting');
      void connect();
    } else {
      setConnectionState('polling');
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
      cancelled = true;
      clearReconnectTimer();
      if (source) {
        source.close();
        source = null;
      }
      clearInterval(pollTimer);
      appStateSub.remove();
    };
  }, [disabled]);

  return connectionState;
}
