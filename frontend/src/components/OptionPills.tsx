// A row of buttons where the user can choose one option.

import { Pressable, Text, View } from 'react-native';
import type { Option } from '../services/incidentApi';

interface OptionPillsProps {
  options: Option[];
  selectedId: number | null;
  onSelect: (id: number) => void;
}

export function OptionPills({
  options,
  selectedId,
  onSelect,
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
            className={`rounded-full border px-4 py-2 ${
              selected ? 'border-navy bg-navy' : 'border-slate-400 bg-white'
            }`}
          >
            <Text className={`text-sm font-semibold ${selected ? 'text-white' : 'text-navy'}`}>
              {option.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
