// Sends one alert to one device.
// TEMPORARY: Firebase is not connected yet, so every try is a failure (FR-AN-07).

export async function sendPush(_deviceToken: string, _message: string): Promise<void> {
  throw new Error('Firebase is not connected yet.');
}
