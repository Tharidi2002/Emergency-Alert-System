import { useState } from 'react';
import { registerDevice } from '../services/communicationApi';
import type { DevicePlatform, DeviceResponse } from '../types/communication';

export interface DeviceRegistrationState {
  device: DeviceResponse | null;
  loading: boolean;
  error: string | null;
  register: (deviceToken: string, platform: DevicePlatform) => Promise<void>;
}

export function useDeviceRegistration(developmentUserId: number): DeviceRegistrationState {
  const [device, setDevice] = useState<DeviceResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const register = async (deviceToken: string, platform: DevicePlatform): Promise<void> => {
    if (deviceToken.trim().length === 0) {
      setError('A device token is required.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      // The token remains confined to the request payload and is never stored in response state.
      const registered = await registerDevice(developmentUserId, {
        deviceToken,
        platform,
      });
      setDevice(registered);
    } catch {
      setError('Unable to register this device. Check the connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return { device, loading, error, register };
}
