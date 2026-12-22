import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { statusStyles as styles } from './statusStyles';

export const WIDE_BREAKPOINT = 960;

interface SplitWorkspaceProps {
  master: ReactNode;
  detail: ReactNode;
  hasActiveDetail: boolean;
}

/**
 * Uses the full desktop viewport width with side-by-side Master + Inspector panes.
 * On narrower mobile viewports, elevates an active Inspector panel above the list
 * so details are immediately visible without scrolling past all list cards.
 */
export function SplitWorkspace({
  master,
  detail,
  hasActiveDetail,
}: SplitWorkspaceProps): React.JSX.Element {
  const { width } = useWindowDimensions();
  const isWide = width >= WIDE_BREAKPOINT;

  if (isWide) {
    return (
      <View style={styles.splitRow}>
        <View style={styles.masterPaneWide}>{master}</View>
        <View style={styles.detailPaneWide}>{detail}</View>
      </View>
    );
  }

  return (
    <View style={styles.splitColumn}>
      {hasActiveDetail ? detail : null}
      <View style={styles.section}>{master}</View>
    </View>
  );
}
