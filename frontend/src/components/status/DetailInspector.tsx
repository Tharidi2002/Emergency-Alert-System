import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { StatusBadge, type BadgeTone } from '../StatusBadge';

interface DetailInspectorProps {
  eyebrow: string;
  title: string;
  subtitle?: string;
  statusLabel?: string;
  statusTone?: BadgeTone;
  onClose?: () => void;
  children: ReactNode;
}

export function DetailInspector({
  eyebrow,
  title,
  subtitle,
  statusLabel,
  statusTone = 'info',
  onClose,
  children,
}: DetailInspectorProps): React.JSX.Element {
  return (
    <View className="overflow-hidden rounded-xl border-2 border-cobalt bg-[#EAF3FB]">
      <View className="h-1 w-full bg-signalCyan" />
      <View className="flex-row flex-wrap items-start justify-between gap-2.5 bg-cobalt px-4 py-3.5">
        <View className="shrink">
          <Text className="text-[11px] font-bold uppercase tracking-wider text-signalCyan">
            {eyebrow}
          </Text>
          <Text className="mt-0.5 text-lg font-extrabold text-white">{title}</Text>
          {subtitle ? <Text className="mt-0.5 text-xs text-slate-300">{subtitle}</Text> : null}
        </View>
        <View className="flex-row flex-wrap items-center gap-1.5">
          {statusLabel ? <StatusBadge label={statusLabel} tone={statusTone} /> : null}
          {onClose ? (
            <Pressable
              accessibilityRole="button"
              className="rounded-lg border border-sky-800 bg-cobaltLight px-2.5 py-1.5"
              onPress={onClose}
            >
              <Text className="text-xs font-bold text-white">Close</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <View className="p-4">{children}</View>
    </View>
  );
}

interface InspectorEmptyStateProps {
  title: string;
  description: string;
  loading?: boolean;
  loadingLabel?: string;
}

export function InspectorEmptyState({
  title,
  description,
  loading = false,
  loadingLabel = 'Loading details',
}: InspectorEmptyStateProps): React.JSX.Element {
  if (loading) {
    return (
      <View className="min-h-[240px] items-center justify-center gap-2 rounded-xl border border-dashed border-sky-300 bg-[#F5F9FD] p-7">
        <ActivityIndicator accessibilityLabel={loadingLabel} color="#0A2540" />
        <Text className="text-sm text-slate-500">Loading details...</Text>
      </View>
    );
  }

  return (
    <View className="min-h-[240px] items-center justify-center rounded-xl border border-dashed border-sky-300 bg-[#F5F9FD] p-7">
      <Text className="mb-1.5 text-center text-base font-bold text-cobalt">{title}</Text>
      <Text className="max-w-[340px] text-center text-sm text-slate-500">{description}</Text>
    </View>
  );
}
