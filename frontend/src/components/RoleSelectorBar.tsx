import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ROLE_PRESETS } from '../constants/sampleStatusData';
import type { ActorSession, UserRole } from '../types/status';

interface RoleSelectorBarProps {
  activeActor: ActorSession;
  onSelectActor: (actor: ActorSession) => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  Administrator: 'Administrator',
  Government_Officer: 'Gov. Officer',
  Emergency_Team: 'Responder',
  Civilian: 'Civilian',
};

export function RoleSelectorBar({
  activeActor,
  onSelectActor,
}: RoleSelectorBarProps): React.JSX.Element {
  return (
    <View style={styles.container}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>Active Role Workspace</Text>
        <Text style={styles.actorMeta}>
          {activeActor.displayName} (ID #{activeActor.userId})
        </Text>
      </View>
      <View style={styles.chipsRow}>
        {ROLE_PRESETS.map((preset) => {
          const selected = preset.role === activeActor.role;
          return (
            <Pressable
              accessibilityRole="button"
              key={preset.role}
              onPress={() => onSelectActor(preset)}
              style={[styles.chip, selected && styles.chipActive]}
            >
              <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                {ROLE_LABELS[preset.role]}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 14,
    padding: 14,
  },
  labelRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  label: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '700',
  },
  actorMeta: {
    color: '#64748B',
    fontSize: 12,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    backgroundColor: '#F8FAFC',
    borderColor: '#CBD5E1',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipActive: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  chipText: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
});
