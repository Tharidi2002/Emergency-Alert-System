export async function setupEmergencyPushNotifications(): Promise<void> {
  const { registerForEmergencyNotifications } = await import(
    '../module07/services/notifications'
  );
  await registerForEmergencyNotifications();
}
