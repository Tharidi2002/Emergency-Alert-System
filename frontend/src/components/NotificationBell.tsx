// The bell that tells the admin about new reports (US-DR-003).

import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import {
  getNotifications,
  markReportViewed,
  type AdminNotification,
} from '../services/incidentApi';

const CHECK_EVERY = 15000; // 15 seconds

interface NotificationBellProps {
  busy: boolean; // True while the admin has another box open
  reportCount: number; // When this changes, the bell checks again
  onOpen: (incidentId: number) => void;
}

export function NotificationBell({
  busy,
  reportCount,
  onOpen,
}: NotificationBellProps): React.JSX.Element {
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [open, setOpen] = useState(false);
  const [arrived, setArrived] = useState(false); // True when a new one has just come in
  const newestId = useRef<number | null>(null); // null means the first check is not done yet

  // Asks the backend for notifications now, and then again every 15 seconds.
  useEffect(() => {
    let active = true;

    async function check(): Promise<void> {
      try {
        const list = await getNotifications();
        if (!active) return;
        setNotifications(list);

        // The newest is first. A bigger ID than last time means a new report arrived.
        const latest = list[0]?.id ?? 0;
        if (newestId.current !== null && latest > newestId.current) setArrived(true);
        newestId.current = Math.max(newestId.current ?? 0, latest);
      } catch {
        // No message here, or it would pop up every 15 seconds. It tries again by itself.
      }
    }

    check();
    const timer = setInterval(check, CHECK_EVERY);
    return () => {
      active = false;
      clearInterval(timer); // Stop checking when the screen closes
    };
  }, [reportCount]);

  function close(): void {
    setOpen(false);
    setArrived(false);
  }

  function openNotification(notification: AdminNotification): void {
    close();
    onOpen(notification.incidentId);
    if (notification.viewed) return;

    // Lower the number at once, then save it. If saving fails, the number comes back by itself.
    setNotifications((list) =>
      list.map((item) => (item.id === notification.id ? { ...item, viewed: true } : item)),
    );
    markReportViewed(notification.incidentId).catch(() => undefined);
  }

  // The number shows only the reports that no admin has opened yet.
  const count = notifications.filter((notification) => !notification.viewed).length;

  return (
    <>
      <Pressable
        role="button"
        accessibilityLabel={`Notifications, ${count} new`}
        onPress={() => setOpen(true)}
        className="p-2"
      >
        <Text className="text-2xl">🔔</Text>
        {count > 0 && (
          <View className="absolute right-0 top-0 min-w-[20px] items-center rounded-full bg-red-600 px-1">
            <Text className="text-xs font-bold text-white">{count}</Text>
          </View>
        )}
      </Pressable>

      {/* Opens by itself for a new report, but waits if the admin is busy */}
      <Modal
        visible={open || (arrived && !busy)}
        transparent
        animationType="fade"
        onRequestClose={close}
      >
        <View className="flex-1 items-center justify-center bg-black/50 p-6">
          <View className="max-h-full w-full max-w-md rounded-xl bg-white p-6">
            <Text className="text-lg font-bold text-navy">
              {arrived ? 'A new report has arrived' : 'Notifications'}
            </Text>

            <ScrollView className="mt-3">
              {notifications.length === 0 && (
                <Text className="text-sm text-slate-600">There are no notifications.</Text>
              )}
              {/* Orange border means new. Grey means already opened. */}
              {notifications.map((notification) => (
                <Pressable
                  key={notification.id}
                  role="button"
                  onPress={() => openNotification(notification)}
                  className={`mb-2 rounded-lg border p-3 ${
                    notification.viewed ? 'border-slate-200 bg-slate-100' : 'border-brand bg-white'
                  }`}
                >
                  <Text className="text-sm font-semibold text-navy">{notification.message}</Text>
                  <Text className="mt-1 text-xs text-slate-600">
                    Report #{notification.incidentId} |{' '}
                    {new Date(notification.createdAt).toLocaleString()}
                    {notification.viewed ? ' | Opened' : ''}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            <Pressable
              role="button"
              onPress={close}
              className="mt-4 items-center rounded-lg bg-navy p-3"
            >
              <Text className="font-bold text-white">Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}
