// The small round icon of a disaster type.

import { Image, View, type ImageSourcePropType } from 'react-native';

// The first matching word in the name decides the icon.
const LOOKS: { word: string; icon: ImageSourcePropType; colour: string }[] = [
  { word: 'cyclone', icon: require('../../assets/icons/tornado.png'), colour: 'bg-slate-600' },
  { word: 'earthquake', icon: require('../../assets/icons/activity.png'), colour: 'bg-amber-700' },
  { word: 'fire', icon: require('../../assets/icons/flame.png'), colour: 'bg-red-600' },
  { word: 'flood', icon: require('../../assets/icons/droplets.png'), colour: 'bg-blue-600' },
  { word: 'industrial', icon: require('../../assets/icons/factory.png'), colour: 'bg-violet-700' },
  { word: 'landslide', icon: require('../../assets/icons/mountain.png'), colour: 'bg-stone-600' },
  { word: 'lightning', icon: require('../../assets/icons/zap.png'), colour: 'bg-yellow-600' },
  { word: 'road', icon: require('../../assets/icons/car.png'), colour: 'bg-orange-700' },
  {
    word: 'storm',
    icon: require('../../assets/icons/cloud-lightning.png'),
    colour: 'bg-indigo-600',
  },
  { word: 'tsunami', icon: require('../../assets/icons/waves.png'), colour: 'bg-teal-700' },
];

// For a new type without its own icon, so nothing breaks when an admin adds one.
const OTHER = { icon: require('../../assets/icons/triangle-alert.png'), colour: 'bg-slate-600' };

export function DisasterTypeIcon({ type }: { type: string }): React.JSX.Element {
  const { icon, colour } = LOOKS.find(({ word }) => type.toLowerCase().includes(word)) ?? OTHER;
  return (
    <View className={`h-7 w-7 items-center justify-center rounded-full ${colour}`}>
      <Image source={icon} style={{ width: 16, height: 16 }} />
    </View>
  );
}
