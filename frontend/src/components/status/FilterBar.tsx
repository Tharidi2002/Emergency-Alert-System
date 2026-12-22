import { Pressable, Text, TextInput, View } from 'react-native';
import { statusStyles as styles } from './statusStyles';

export type SeverityFilter = 'All' | 'High' | 'Medium' | 'Low';

const SEVERITY_OPTIONS: ReadonlyArray<SeverityFilter> = ['All', 'High', 'Medium', 'Low'];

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
    <View style={styles.filterCard}>
      <TextInput
        onChangeText={onChangeSearch}
        placeholder={placeholder}
        placeholderTextColor="#94A3B8"
        style={styles.input}
        value={searchQuery}
      />
      <View style={styles.filterRow}>
        {SEVERITY_OPTIONS.map((sev) => {
          const active = severityFilter === sev;
          return (
            <Pressable
              accessibilityRole="button"
              key={sev}
              onPress={() => onChangeSeverity(sev)}
              style={[styles.filterChip, active && styles.filterChipActive]}
            >
              <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                {sev === 'All' ? 'All Severities' : sev}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
