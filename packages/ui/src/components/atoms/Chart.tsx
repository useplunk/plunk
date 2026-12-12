'use client';

import * as React from 'react';
import * as RechartsPrimitive from 'recharts';

import {cn} from '../../lib';

export type ChartConfig = Record<
  string,
  {
    label?: React.ReactNode;
    color?: string;
  }
>;

interface ChartContainerProps extends React.ComponentProps<'div'> {
  config: ChartConfig;
  children: React.ComponentProps<typeof RechartsPrimitive.ResponsiveContainer>['children'];
}

function ChartContainer({id, className, children, config, ref, ...props}: ChartContainerProps) {
  const uniqueId = React.useId();
  const chartId = `chart-${id || uniqueId.replace(/:/g, '')}`;

  return (
    <div
      data-chart={chartId}
      ref={ref}
      className={cn('flex aspect-video justify-center text-xs', className)}
      {...props}
    >
      <ChartStyle id={chartId} config={config} />
      <RechartsPrimitive.ResponsiveContainer>{children}</RechartsPrimitive.ResponsiveContainer>
    </div>
  );
}
ChartContainer.displayName = 'ChartContainer';

const ChartStyle = ({id, config}: {id: string; config: ChartConfig}) => {
  const colors = Object.entries(config).filter(([, item]) => item.color);

  if (!colors.length) {
    return null;
  }

  return (
    <style
      dangerouslySetInnerHTML={{
        __html: `[data-chart="${id}"] {\n${colors.map(([key, item]) => `  --color-${key}: ${item.color};`).join('\n')}\n}`,
      }}
    />
  );
};

const ChartTooltip = RechartsPrimitive.Tooltip;

export {ChartContainer, ChartTooltip};
