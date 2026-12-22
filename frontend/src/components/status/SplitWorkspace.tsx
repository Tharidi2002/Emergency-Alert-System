import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

export const WIDE_BREAKPOINT = 960;

interface SplitWorkspaceProps {
  master: ReactNode;
  detail: ReactNode;
  hasActiveDetail: boolean;
}

export function SplitWorkspace({
  master,
  detail,
  hasActiveDetail,
}: SplitWorkspaceProps): React.JSX.Element {
  const { width } = useWindowDimensions();
  const isWide = width >= WIDE_BREAKPOINT;

  if (isWide) {
    return (
      <View className="w-full flex-row items-start gap-5">
        <View className="min-w-0 flex-1 gap-3">{master}</View>
        <View className="w-[45%] min-w-0 gap-3">{detail}</View>
      </View>
    );
  }

  return (
    <View className="w-full gap-3.5">
      {hasActiveDetail ? detail : null}
      <View className="gap-3">{master}</View>
    </View>
  );
}
