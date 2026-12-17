import { AreaChart, type ChartProps } from "@fluentui/react-charts";

export const USAGE_CHART_WIDTH = 176;
export const USAGE_CHART_HEIGHT = 80;

/**
 * The sparkline. It lives in its own module so `@fluentui/react-charts` loads on demand
 * (SystemUsage lazy-loads it), keeping the charting library out of the startup bundle.
 */
export default function UsageChart({ data }: { data: ChartProps }) {
  return (
    <AreaChart
      data={data}
      width={USAGE_CHART_WIDTH}
      height={USAGE_CHART_HEIGHT}
      margins={{ top: 2, right: 2, bottom: 2, left: 2 }}
      yMinValue={0}
      yMaxValue={100}
      yAxisTickCount={2}
      yAxisTickFormat={() => ""}
      tickValues={[]}
      hideLegend
      hideTooltip
    />
  );
}
