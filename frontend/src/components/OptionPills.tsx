// A row of buttons where the user can choose one option.

import { Pressable, Text, View } from 'react-native';
import type { Option } from '../services/incidentApi';
import { DisasterTypeIcon } from './DisasterTypeIcon';

interface OptionPillsProps {
  options: Option[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  showIcons?: boolean; // Only for disaster types
}

export function OptionPills({
  options,
  selectedId,
  onSelect,
  showIcons = false,
}: OptionPillsProps): React.JSX.Element {
  return (
    <View className="flex-row flex-wrap gap-2">
      {options.map((option) => {
        const selected = option.id === selectedId;
        return (
          <Pressable
            key={option.id}
            role="radio"
            aria-checked={selected}
            onPress={() => onSelect(option.id)}
            // The selected button is navy, the others are white.
            className={`flex-row items-center gap-2 rounded-full border py-2 ${showIcons ? 'pl-2 pr-4' : 'px-4'} ${
              selected ? 'border-navy bg-navy' : 'border-slate-400 bg-white'
            }`}
          >
            {showIcons && <DisasterTypeIcon type={option.name} />}
            <Text className={`text-sm font-semibold ${selected ? 'text-white' : 'text-navy'}`}>
              {option.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
