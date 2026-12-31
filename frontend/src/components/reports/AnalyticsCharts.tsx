import { Text, View } from 'react-native';
import { getSeverityColor } from '../../utils/statusFormatters';
import type {
  CategoryBreakdownItem,
  ResponseTimeReport,
  SeverityBreakdownItem,
  TrendPoint,
} from '../../types/reports';

function formatMins(value: number | null): string {
  if (value === null) return 'N/A';
  if (value >= 60) {
    const hrs = Math.floor(value / 60);
    const mins = Math.round(value % 60);
    return `${hrs}h ${mins}m`;
  }
  return `${value}m`;
}

// Vertical grouped column graph for monthly disasters vs incidents
export function TrendColumnChart({
  trends,
}: {
  trends: ReadonlyArray<TrendPoint>;
}): React.JSX.Element {
  const maxVal = Math.max(
    1,
    ...trends.map((item) => Math.max(item.disasterCount, item.incidentCount)),
  );
  const midVal = maxVal / 2;
  const maxBarHeight = 140;

  return (
    <View className="gap-4 rounded-xl border border-slate-200 bg-white p-4">
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <View>
          <Text className="text-sm font-extrabold text-cobalt">
            Monthly Disaster & Incident Trends
          </Text>
          <Text className="mt-0.5 text-xs text-slate-500">
            Side-by-side comparison of disasters and incident reports by month
          </Text>
        </View>
        <View className="flex-row items-center gap-3">
          <View className="flex-row items-center gap-1.5">
            <View className="h-2.5 w-2.5 rounded-sm bg-cobalt" />
            <Text className="text-xs font-semibold text-slate-600">Disasters</Text>
          </View>
          <View className="flex-row items-center gap-1.5">
            <View className="h-2.5 w-2.5 rounded-sm bg-alertOrange" />
            <Text className="text-xs font-semibold text-slate-600">Incidents</Text>
          </View>
        </View>
      </View>

      <View className="flex-row items-end gap-3 pt-2">
        {/* Y-axis scale */}
        <View className="justify-between pb-6 pr-2" style={{ height: maxBarHeight + 28 }}>
          <Text className="text-right text-[11px] font-semibold text-slate-400">{maxVal}</Text>
          {Number.isInteger(midVal) && (
            <Text className="text-right text-[11px] font-semibold text-slate-400">{midVal}</Text>
          )}
          <Text className="text-right text-[11px] font-semibold text-slate-400">0</Text>
        </View>

        {/* Columns area */}
        <View className="flex-1 flex-row items-end justify-around border-b border-l border-slate-200 px-3 pt-3">
          {trends.map((point) => {
            const disasterHeight =
              point.disasterCount > 0
                ? Math.max(10, Math.round((point.disasterCount / maxVal) * maxBarHeight))
                : 4;
            const incidentHeight =
              point.incidentCount > 0
                ? Math.max(10, Math.round((point.incidentCount / maxVal) * maxBarHeight))
                : 4;

            return (
              <View className="items-center px-2" key={point.period}>
                <View className="flex-row items-end gap-1.5" style={{ height: maxBarHeight + 20 }}>
                  <View className="items-center">
                    <Text className="mb-1 text-[10px] font-bold text-cobalt">
                      {point.disasterCount}
                    </Text>
                    <View
                      className="w-6 rounded-t-md"
                      style={{
                        height: disasterHeight,
                        backgroundColor: point.disasterCount > 0 ? '#0c2742' : '#E2E8F0',
                      }}
                    />
                  </View>

                  <View className="items-center">
                    <Text className="mb-1 text-[10px] font-bold text-alertOrange">
                      {point.incidentCount}
                    </Text>
                    <View
                      className="w-6 rounded-t-md"
                      style={{
                        height: incidentHeight,
                        backgroundColor: point.incidentCount > 0 ? '#fd6f03' : '#E2E8F0',
                      }}
                    />
                  </View>
                </View>

                <Text className="mt-2 pb-1 text-xs font-semibold text-slate-600">
                  {point.period}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

// Grouped horizontal comparison chart by disaster category
export function CategoryGroupedChart({
  items,
}: {
  items: ReadonlyArray<CategoryBreakdownItem>;
}): React.JSX.Element {
  const maxVal = Math.max(
    1,
    ...items.map((item) => Math.max(item.disasterCount, item.incidentCount)),
  );

  return (
    <View className="flex-1 gap-3.5 rounded-xl border border-slate-200 bg-white p-4">
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Text className="text-sm font-extrabold text-cobalt">
          Disasters & Incidents by Category
        </Text>
        <View className="flex-row items-center gap-3">
          <View className="flex-row items-center gap-1">
            <View className="h-2 w-2 rounded-full bg-cobalt" />
            <Text className="text-[11px] font-semibold text-slate-500">Disasters</Text>
          </View>
          <View className="flex-row items-center gap-1">
            <View className="h-2 w-2 rounded-full bg-alertOrange" />
            <Text className="text-[11px] font-semibold text-slate-500">Incidents</Text>
          </View>
        </View>
      </View>

      {items.map((item) => {
        const dPct = item.disasterCount > 0 ? Math.max(8, (item.disasterCount / maxVal) * 100) : 0;
        const iPct = item.incidentCount > 0 ? Math.max(8, (item.incidentCount / maxVal) * 100) : 0;

        return (
          <View className="gap-1.5 rounded-lg border border-slate-100 bg-slate-50 p-3" key={item.category}>
            <View className="flex-row items-center justify-between">
              <Text className="text-sm font-bold text-slate-800">{item.category}</Text>
              <Text className="text-xs font-semibold text-slate-500">
                Avg resolve: {formatMins(item.avgResolutionMinutes)}
              </Text>
            </View>

            <View className="flex-row items-center gap-2">
              <Text className="w-16 text-[11px] font-semibold text-slate-500">Disasters</Text>
              <View className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200">
                {dPct > 0 ? (
                  <View
                    className="h-full rounded-full bg-cobalt"
                    style={{ width: `${dPct}%` }}
                  />
                ) : null}
              </View>
              <Text className="w-7 text-right text-xs font-bold text-cobalt">
                {item.disasterCount}
              </Text>
            </View>

            <View className="flex-row items-center gap-2">
              <Text className="w-16 text-[11px] font-semibold text-slate-500">Incidents</Text>
              <View className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200">
                {iPct > 0 ? (
                  <View
                    className="h-full rounded-full bg-alertOrange"
                    style={{ width: `${iPct}%` }}
                  />
                ) : null}
              </View>
              <Text className="w-7 text-right text-xs font-bold text-alertOrange">
                {item.incidentCount}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

// Stacked proportion bar + breakdown for severity distribution
export function SeverityDistributionChart({
  items,
}: {
  items: ReadonlyArray<SeverityBreakdownItem>;
}): React.JSX.Element {
  return (
    <View className="flex-1 gap-3.5 rounded-xl border border-slate-200 bg-white p-4">
      <View>
        <Text className="text-sm font-extrabold text-cobalt">Severity Distribution</Text>
        <Text className="mt-0.5 text-xs text-slate-500">
          Combined share of disasters and incidents by severity level
        </Text>
      </View>

      {/* Stacked proportion strip */}
      <View className="h-5 w-full flex-row overflow-hidden rounded-full bg-slate-200">
        {items.map((item) => (
          <View
            key={item.severity}
            testID={`severity-segment-${item.levelNo}`}
            style={{
              width: `${Math.max(4, item.sharePercent)}%`,
              backgroundColor: getSeverityColor(item.severity, item.color),
            }}
          />
        ))}
      </View>

      <View className="gap-2.5">
        {items.map((item) => (
          <View
            className="flex-row items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5"
            key={item.severity}
          >
            <View className="flex-row items-center gap-2.5">
              <View
                testID={`severity-key-${item.levelNo}`}
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: getSeverityColor(item.severity, item.color) }}
              />
              <View>
                <Text className="text-sm font-bold text-slate-800">{item.severity}</Text>
                <Text className="text-xs text-slate-500">
                  {item.disasterCount} disaster(s) | {item.incidentCount} incident(s)
                </Text>
              </View>
            </View>
            <Text className="text-sm font-extrabold text-cobalt">{item.sharePercent}%</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// Stage-by-stage response time bar graph
export function ResponseTimeBarChart({
  report,
}: {
  report: ResponseTimeReport;
}): React.JSX.Element {
  const stages = [
    { label: 'Verification', value: report.avgVerificationMinutes, color: '#0c2742' },
    { label: 'Authority Allocation', value: report.avgAllocationMinutes, color: '#143a60' },
    { label: 'Team Dispatch', value: report.avgDispatchMinutes, color: '#fd6f03' },
    { label: 'Full Resolution', value: report.avgResolutionMinutes, color: '#07cefe' },
  ];

  const maxMinutes = Math.max(
    1,
    ...stages.map((s) => (s.value !== null ? s.value : 0)),
  );

  return (
    <View className="gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <View>
        <Text className="text-sm font-extrabold text-cobalt">
          Average Response-Time Pipeline
        </Text>
        <Text className="mt-0.5 text-xs text-slate-500">
          Average elapsed time from incident report to each response stage
        </Text>
      </View>

      {stages.map((stage) => {
        const pct =
          stage.value !== null ? Math.max(8, Math.round((stage.value / maxMinutes) * 100)) : 0;
        return (
          <View className="gap-1" key={stage.label}>
            <View className="flex-row items-center justify-between">
              <Text className="text-xs font-semibold text-slate-700">{stage.label}</Text>
              <Text className="text-xs font-bold text-cobalt">{formatMins(stage.value)}</Text>
            </View>
            <View className="h-3 w-full overflow-hidden rounded-full bg-slate-200">
              {pct > 0 ? (
                <View
                  className="h-full rounded-full"
                  style={{ width: `${pct}%`, backgroundColor: stage.color }}
                />
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}
