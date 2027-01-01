// The list of notifications on a dashboard. It shows the newest 3 until "Show all" is pressed.

import { useState } from 'react';
import { Image, Pressable, Text, View, type ImageSourcePropType } from 'react-native';
import type { NotificationItem } from '../module07/services/api';

const SHOW_FIRST = 3;

// The icon and its background for each kind of notification.
function getLook(event: string): { icon: ImageSourcePropType; colour: string } {
  if (event === 'Disaster_Alert') {
    return { icon: require('../../assets/icons/siren.png'), colour: 'bg-red-600' };
  }
  if (event === 'Incident_Alert') {
    return { icon: require('../../assets/icons/triangle-alert.png'), colour: 'bg-amber-600' };
  }
  if (event === 'Chat_Message') {
    return { icon: require('../../assets/icons/message-square.png'), colour: 'bg-blue-600' };
  }
  return { icon: require('../../assets/icons/megaphone.png'), colour: 'bg-slate-600' };
}

interface NotificationListProps {
  notifications: NotificationItem[];
  emptyText: string;
}

export function NotificationList({
  notifications,
  emptyText,
}: NotificationListProps): React.JSX.Element {
  const [showAll, setShowAll] = useState(false);

  if (notifications.length === 0) {
    return (
      <Text className="mt-4 rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-600">
        {emptyText}
      </Text>
    );
  }

  const shown = showAll ? notifications : notifications.slice(0, SHOW_FIRST);

  return (
    <View>
      {shown.map((notification) => {
        const { icon, colour } = getLook(notification.event);
        return (
          <View
            key={notification.notificationId}
            className="mt-3 flex-row gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
          >
            <View className={`h-9 w-9 items-center justify-center rounded-full ${colour}`}>
              <Image source={icon} style={{ width: 18, height: 18 }} />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-bold text-navy">
                {notification.event.replaceAll('_', ' ')}
              </Text>
              <Text className="mt-1 text-sm leading-5 text-slate-700">{notification.message}</Text>
            </View>
          </View>
        );
      })}

      {notifications.length > SHOW_FIRST && (
        <Pressable
          role="button"
          onPress={() => setShowAll(!showAll)}
          className="mt-3 items-center rounded-lg border border-slate-300 p-3 hover:bg-slate-50"
        >
          <Text className="text-sm font-bold text-navy">
            {showAll ? 'Show less' : `Show all (${notifications.length})`}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
