// The top bar and sidebar around every page after login. All 8 modules share it.
// To add a page to the menu, see src/navigation/menuConfig.ts.

import { useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import type { UserSession } from '../../module07/services/api';
import { getMenu, type MenuKey } from '../../navigation/menuConfig';
import { AppHeader } from '../AppHeader';
import { SignOutButton } from '../SignOutButton';

const WIDE_SCREEN = 768; // From this width, the sidebar is always open

interface AppShellProps {
  user: UserSession['user'];
  activeKey: string; // The page that is open now
  onSelect: (key: MenuKey) => void;
  onSignOut: () => void;
  bell?: ReactNode; // Shown next to the user's name
  children: ReactNode; // The page
}

export function AppShell({
  user,
  activeKey,
  onSelect,
  onSignOut,
  bell,
  children,
}: AppShellProps): React.JSX.Element {
  const wide = useWindowDimensions().width >= WIDE_SCREEN;
  const [menuOpen, setMenuOpen] = useState(false); // Only used on a small screen

  const userDetails = (
    <View className={wide ? 'items-end' : 'px-3 pb-4'}>
      <Text className="text-sm font-bold text-white">{user.username}</Text>
      <Text className="text-xs text-cyan">{user.role.replace('_', ' ')}</Text>
    </View>
  );

  const sidebar = (
    <View className="h-full w-60 bg-navy">
      <ScrollView contentContainerClassName="p-3">
        {!wide && userDetails}
        {getMenu(user.role).map(({ key, label, icon }) => (
          <Pressable
            key={key}
            role="link"
            aria-current={key === activeKey ? 'page' : undefined}
            onPress={() => {
              setMenuOpen(false);
              onSelect(key);
            }}
            className={`mb-1 flex-row items-center gap-3 rounded-lg border-l-4 px-3 py-3 ${
              key === activeKey
                ? 'border-brand bg-white/15'
                : 'border-transparent hover:bg-white/10'
            }`}
          >
            <Image source={icon} style={{ width: 20, height: 20 }} />
            <Text
              className={`flex-1 text-sm ${
                key === activeKey ? 'font-bold text-white' : 'font-medium text-slate-200'
              }`}
            >
              {label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );

  const menuButton = (
    <Pressable
      role="button"
      accessibilityLabel={menuOpen ? 'Close menu' : 'Open menu'}
      onPress={() => setMenuOpen(!menuOpen)}
      className="rounded-lg p-2 hover:bg-white/10"
    >
      <Image source={require('../../../assets/icons/menu.png')} style={{ width: 24, height: 24 }} />
    </Pressable>
  );

  return (
    <View className="flex-1 bg-page">
      <AppHeader left={!wide && menuButton}>
        {bell}
        {wide && userDetails}
        <SignOutButton onPress={onSignOut} />
      </AppHeader>

      <View className="flex-1 flex-row">
        {wide && sidebar}
        <View className="flex-1">{children}</View>

        {/* On a small screen, the menu opens on top of the page */}
        {!wide && menuOpen && (
          <View className="absolute inset-0 z-50 flex-row">
            {sidebar}
            <Pressable
              accessibilityLabel="Close menu by pressing outside"
              onPress={() => setMenuOpen(false)}
              className="flex-1 bg-black/50"
            />
          </View>
        )}
      </View>
    </View>
  );
}
