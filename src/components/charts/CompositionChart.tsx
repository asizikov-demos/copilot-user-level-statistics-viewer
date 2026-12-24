'use client';

import { Tooltip, useTheme } from '@primer/react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Doughnut } from 'react-chartjs-2';
import { ChevronDownIcon, ChevronRightIcon } from '@primer/octicons-react';
import { getIDEIcon } from '../icons/IDEIcons';
import { registerChartJS } from './utils/chartSetup';
import { readChartToken, toRgbColor } from './utils/chartTheme';
import {
  createCompositionChartConfig,
  formatCompositionShare,
  groupCompositionEntries,
  type CompositionEntry,
  type CompositionSlice,
} from './utils/compositionChart';
import { cn } from '../../utils/cn';

registerChartJS();

export interface CompositionChartProps {
  /** Pie for compact tiles; doughnut for standalone cards, with the total in its center */
  variant: 'pie' | 'doughnut';
  entries: readonly CompositionEntry[];
  /** Plural unit for values, such as "interactions" */
  unit: string;
  /** Accessible name for the breakdown list */
  label: string;
  /** "right" moves the legend beside the chart once the container is wide enough */
  legendPlacement?: 'bottom' | 'right';
  /** Surface behind the chart; slice separators use its color */
  surface?: 'default' | 'muted';
  /** Doughnut only. Hide the center total when entries overlap, because their sum double-counts. */
  showTotal?: boolean;
  className?: string;
}

const DOUGHNUT_CUTOUT = '62%';

// Swatch, label, value and share columns are shared by every legend row so figures align.
const LEGEND_ROW_CLASS = 'grid grid-cols-[1.25rem_minmax(0,1fr)_auto_3.5rem] items-center gap-x-2 rounded-sm px-1';
const LEGEND_FOCUS_CLASS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-outlineColor)]';

function Swatch({ color }: { color: string }) {
  return <span aria-hidden="true" className="size-2.5 rounded-full" style={{ backgroundColor: color }} />;
}

function SliceFigures({ slice, unit }: { slice: CompositionSlice; unit: string }) {
  return (
    <>
      <span className="text-right whitespace-nowrap tabular-nums">
        {slice.value.toLocaleString()}
        <span className="sr-only"> {unit}</span>
      </span>
      <span className="text-right tabular-nums text-muted">{formatCompositionShare(slice.share)}</span>
    </>
  );
}

function useLegendLabel(label: string) {
  const labelRef = useRef<HTMLSpanElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState({ label, text: label });

  useEffect(() => {
    const container = labelRef.current;
    const probe = measureRef.current;
    if (!container || !probe) return;
    const update = () => {
      const width = container.getBoundingClientRect().width;
      if (width === 0) return;
      const fits = (text: string) => {
        probe.textContent = text;
        return probe.getBoundingClientRect().width <= width;
      };
      let text = label;
      if (!fits(label)) {
        const characters = Array.from(label);
        text = '…';
        // Favor the end, where generated names usually differ.
        let low = 2;
        let high = characters.length - 1;
        while (low <= high) {
          const kept = Math.floor((low + high) / 2);
          const suffix = Math.max(1, Math.floor(kept * 0.6));
          const candidate = `${characters.slice(0, kept - suffix).join('')}…${characters.slice(-suffix).join('')}`;
          if (fits(candidate)) {
            text = candidate;
            low = kept + 1;
          } else {
            high = kept - 1;
          }
        }
      }
      probe.textContent = '';
      setFit(previous => previous.label === label && previous.text === text ? previous : { label, text });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(container);
    return () => observer.disconnect();
  }, [label]);

  const text = fit.label === label ? fit.text : label;
  const probe = (
    <span aria-hidden="true" className="invisible absolute inset-0 overflow-hidden">
      <span ref={measureRef} className="absolute w-max whitespace-nowrap" />
    </span>
  );
  return { labelRef, probe, text, isTruncated: text !== label };
}

function SliceLabel({ slice }: { slice: CompositionSlice }) {
  const { labelRef, probe, text, isTruncated } = useLegendLabel(slice.label);
  const [isFocused, setIsFocused] = useState(false);
  const Icon = slice.clientKey ? getIDEIcon(slice.clientKey) : null;
  return (
    <span className="flex min-w-0 items-center gap-2">
      {Icon && <span aria-hidden="true" className="shrink-0"><Icon /></span>}
      <span ref={labelRef} className="relative min-w-0 flex-1">
        {probe}
        {isTruncated || isFocused ? (
          <Tooltip type="label" text={isTruncated ? slice.label : ''}>
            <button
              type="button"
              tabIndex={isTruncated ? undefined : -1}
              className={cn('block max-w-full truncate rounded-sm text-left', LEGEND_FOCUS_CLASS)}
              onFocusCapture={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
            >
              {text}
            </button>
          </Tooltip>
        ) : <span className="block truncate">{text}</span>}
      </span>
    </span>
  );
}

function OtherToggle({ slice, unit, count, expanded, listId, onToggle }: {
  slice: CompositionSlice;
  unit: string;
  count: number;
  expanded: boolean;
  listId: string;
  onToggle: () => void;
}) {
  const label = `${slice.label} (${count})`;
  const { labelRef, probe, text, isTruncated } = useLegendLabel(label);
  const ExpandIcon = expanded ? ChevronDownIcon : ChevronRightIcon;
  return (
    <Tooltip text={isTruncated ? label : ''}>
      <button
        type="button"
        className={cn(
          LEGEND_ROW_CLASS,
          'w-full py-1 text-left hover:bg-[var(--control-transparent-bgColor-hover)]',
          LEGEND_FOCUS_CLASS,
        )}
        aria-expanded={expanded}
        aria-controls={listId}
        onClick={onToggle}
      >
        <Swatch color={slice.color} />
        <span className="flex items-center gap-1">
          <span ref={labelRef} className="relative min-w-0 flex-1">
            {probe}
            {isTruncated && <span className="sr-only">{label}</span>}
            <span aria-hidden={isTruncated || undefined} className="block truncate">{text}</span>
          </span>
          <ExpandIcon size={16} className="shrink-0 text-muted print:hidden" />
        </span>
        <SliceFigures slice={slice} unit={unit} />
      </button>
    </Tooltip>
  );
}

/**
 * Pie or doughnut for a single total's part-to-whole breakdown, with an HTML legend that lists
 * every value and share. Small slices beyond the top four are grouped into an expandable "Other".
 */
export default function CompositionChart({
  variant,
  entries,
  unit,
  label,
  legendPlacement = 'bottom',
  surface = 'default',
  showTotal = true,
  className,
}: CompositionChartProps) {
  const { colorScheme } = useTheme();
  const [isOtherExpanded, setIsOtherExpanded] = useState(false);
  const otherListId = useId();
  const group = useMemo(() => groupCompositionEntries(entries), [entries, colorScheme]);
  const { chartData, options } = useMemo(
    () => createCompositionChartConfig({
      group,
      unit,
      cutout: variant === 'pie' ? 0 : DOUGHNUT_CUTOUT,
      borderColor: toRgbColor(readChartToken(surface === 'muted' ? 'bgColor-muted' : 'bgColor-default')),
    }),
    [group, unit, variant, surface, colorScheme],
  );
  if (group.slices.length === 0) return null;

  const isDoughnut = variant === 'doughnut';
  const isLegendRight = legendPlacement === 'right';

  return (
    <div className={cn(isLegendRight && '@container', className)}>
      <div
        className={cn(
          'flex flex-col gap-4',
          // Capped legends keep each value near its label on wide cards.
          isLegendRight ? '@md:flex-row @md:items-center @md:justify-center @md:gap-6' : 'mx-auto w-full max-w-sm',
        )}
      >
        <div className={cn('relative w-full', isDoughnut ? 'h-52' : 'h-40', isLegendRight && '@md:w-52 @md:shrink-0')}>
          <div className="relative z-10 h-full w-full">
            <Doughnut data={chartData} options={options} aria-hidden="true" />
          </div>
          {isDoughnut && showTotal && (
            <p className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center">
              <span className="sr-only">Total: </span>
              <span className="text-xl font-semibold leading-none tabular-nums text-default">
                {group.total.toLocaleString()}
              </span>
              <span className="mt-1 text-xs text-muted">{unit}</span>
            </p>
          )}
        </div>

        <ul aria-label={label} className={cn('-mx-1 min-w-0 text-sm text-default', isLegendRight && '@md:max-w-sm @md:flex-1')}>
          {group.slices.map((slice, index) =>
            slice.isOther ? (
              <li key="__other__">
                <OtherToggle
                  slice={slice}
                  unit={unit}
                  count={group.otherEntries.length}
                  expanded={isOtherExpanded}
                  listId={otherListId}
                  onToggle={() => setIsOtherExpanded(expanded => !expanded)}
                />
                <ul id={otherListId} hidden={!isOtherExpanded} className="pb-1 text-xs text-muted">
                  {group.otherEntries.map((entry, entryIndex) => (
                    <li key={`${entryIndex}-${entry.label}`} className={cn(LEGEND_ROW_CLASS, 'py-0.5')}>
                      <Swatch color={entry.color} />
                      <SliceLabel slice={entry} />
                      <SliceFigures slice={entry} unit={unit} />
                    </li>
                  ))}
                </ul>
              </li>
            ) : (
              <li key={`${index}-${slice.label}`} className={cn(LEGEND_ROW_CLASS, 'py-1')}>
                <Swatch color={slice.color} />
                <SliceLabel slice={slice} />
                <SliceFigures slice={slice} unit={unit} />
              </li>
            ),
          )}
        </ul>
      </div>
    </div>
  );
}
