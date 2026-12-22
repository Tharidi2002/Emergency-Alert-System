import { Pressable, Text, TextInput, View } from 'react-native';

export type SeverityFilter = 'All' | 'High' | 'Medium' | 'Low';

const SEVERITIES: ReadonlyArray<SeverityFilter> = ['All', 'High', 'Medium', 'Low'];

interface FilterBarProps {
  searchQuery: string;
  onChangeSearch: (value: string) => void;
  severityFilter: SeverityFilter;
  onChangeSeverity: (value: SeverityFilter) => void;
  placeholder?: string;
}

export function FilterBar({
  searchQuery,
  onChangeSearch,
  severityFilter,
  onChangeSeverity,
  placeholder = 'Search by name, type, or status...',
}: FilterBarProps): React.JSX.Element {
  return (
    <View className="gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5">
      <TextInput
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
        onChangeText={onChangeSearch}
        placeholder={placeholder}
        placeholderTextColor="#94A3B8"
        value={searchQuery}
      />
      <View className="flex-row flex-wrap gap-2">
        {SEVERITIES.map((sev) => {
          const active = severityFilter === sev;
          return (
            <Pressable
              accessibilityRole="button"
              className={`rounded-full border px-3 py-1.5 ${
                active ? 'border-cobalt bg-cobalt' : 'border-slate-300 bg-white'
              }`}
              key={sev}
              onPress={() => onChangeSeverity(sev)}
            >
              <Text
                className={`text-xs font-semibold ${active ? 'text-white' : 'text-slate-700'}`}
              >
                {sev === 'All' ? 'All Severities' : sev}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
