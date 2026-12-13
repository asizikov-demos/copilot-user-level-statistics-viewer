import { Banner } from '@primer/react';
import { PeopleIcon } from '@primer/octicons-react';
import { phaseDefinition, phaseDefinitions, phaseKey, phaseVersion } from '../../../../domain/aiAdoptionPhases';
import type { AiAdoptionPhaseReadModel } from '../../../../read-models/aiAdoptionPhases';
import EmptyState from '../../../ui/EmptyState';
import { formatAiAdoptionPhaseName, formatNumber } from '../../../../utils/formatters';

interface PhaseDepthHeaderProps {
  aiAdoptionPhaseData: AiAdoptionPhaseReadModel['aiAdoptionPhaseData'];
  versions: string[];
}

const PHASE_COLORS = [
  { fill: 'bg-[var(--borderColor-default)]', text: 'text-default' },
  { fill: 'bg-[var(--display-blue-scale-1)]', text: 'text-[var(--display-blue-scale-9)]' },
  { fill: 'bg-[var(--display-blue-scale-4)]', text: 'text-[var(--fgColor-onEmphasis)]' },
  { fill: 'bg-[var(--display-blue-scale-9)]', text: 'text-[var(--fgColor-onEmphasis)]' },
] as const;

const FALLBACK_COLORS = {
  fill: 'bg-muted ring-1 ring-inset ring-[var(--borderColor-default)]',
  text: 'text-muted',
} as const;

const MIN_LABELLED_SHARE = 5;

function shareOf(value: number, total: number): number {
  return total > 0 ? Math.round((value / total) * 100) : 0;
}

export function PhaseDepthHeader({ aiAdoptionPhaseData, versions }: PhaseDepthHeaderProps) {
  const mixed = versions.length > 1;
  const totalUsers = aiAdoptionPhaseData.reduce((sum, entry) => sum + entry.userCount, 0);
  const counts = new Map(aiAdoptionPhaseData.map(entry => [phaseKey(entry.phase), entry.userCount]));
  const segments = versions.flatMap(version =>
    phaseDefinitions(version).flatMap(({ phaseNumber, name, summary }) => {
      const key = phaseKey({ version, phase_number: phaseNumber });
      const userCount = counts.get(key) ?? 0;
      if (mixed && !userCount) return [];
      const label = phaseNumber === 0 ? name : `Phase ${phaseNumber}`;
      return [{ key, phaseNumber, label: mixed ? `${version} ${label}` : label, summary, userCount, ...PHASE_COLORS[phaseNumber] }];
    })
  );
  const otherSegments = aiAdoptionPhaseData.filter(({ phase }) => !phaseDefinition(phase)).map(({ phase, userCount }) => ({
    key: phaseKey(phase),
    label: phase.phase_number < 0 ? 'Not reported' : `${phaseVersion(phase.version)} ${formatAiAdoptionPhaseName(phase)}`,
    summary: phase.phase_number < 0 ? 'No phase in the export' : 'As reported by GitHub',
    userCount,
    ...FALLBACK_COLORS,
  }));
  const showAgentReach = otherSegments.length === 0;
  const agentReach = segments
    .filter(segment => segment.phaseNumber >= 2)
    .reduce((sum, segment) => sum + segment.userCount, 0);
  const allSegments = [...segments, ...otherSegments];
  const ribbonSummary = allSegments
    .map(segment => `${segment.label}: ${formatNumber(segment.userCount)} (${shareOf(segment.userCount, totalUsers)}%)`)
    .join(', ');

  return (
    <section aria-label="Adoption depth" className="mt-6 rounded-lg border border-default bg-default p-6">
      {totalUsers === 0 ? (
        <EmptyState icon={PeopleIcon} heading="No AI adoption phase data is available in this metrics upload." />
      ) : (
        <>
          {mixed && (
            <div className="mb-4">
              <Banner variant="info">
                <Banner.Title as="h3">This report spans multiple phase definitions ({versions.join(', ')})</Banner.Title>
                <Banner.Description>
                  Each user appears once under their latest reported phase. Differences between versions may reflect changed criteria rather than changed usage.
                </Banner.Description>
              </Banner>
            </div>
          )}
          <p className="max-w-[32ch] text-balance text-2xl font-semibold leading-tight tracking-tight text-default sm:text-[28px]">
            <span className="tabular-nums">{formatNumber(totalUsers)}</span> {totalUsers === 1 ? 'person' : 'people'} used Copilot.{' '}
            {showAgentReach && (agentReach > 0 ? (
              <>
                <span className="tabular-nums text-accent">{formatNumber(agentReach)}</span> reached GitHub agent surfaces.
              </>
            ) : (
              <>None reached GitHub agent surfaces yet.</>
            ))}
          </p>

          <div
            role="img"
            aria-label={`Users by AI adoption phase. ${ribbonSummary}.`}
            className="mt-5 flex h-10 gap-0.5 overflow-hidden rounded-md"
          >
            {allSegments
              .filter(segment => segment.userCount > 0)
              .map(segment => {
                const share = shareOf(segment.userCount, totalUsers);
                return (
                  <div
                    key={segment.key}
                    className={`flex min-w-0 items-center overflow-hidden whitespace-nowrap px-1 text-[11px] font-semibold tabular-nums sm:px-2.5 sm:text-[13px] ${segment.fill} ${segment.text}`}
                    style={{ flexGrow: segment.userCount, flexBasis: 0 }}
                  >
                    {share >= MIN_LABELLED_SHARE ? `${share}%` : null}
                  </div>
                );
              })}
          </div>

          <dl className={`mt-3 grid grid-cols-2 gap-x-5 gap-y-3 ${allSegments.length === 5 ? 'md:grid-cols-5' : 'md:grid-cols-4'}`}>
            {allSegments.map(segment => (
              <div key={segment.key} className="min-w-0 text-xs leading-snug text-muted">
                <dt className="flex items-center gap-1.5 text-[13px] font-semibold text-default">
                  <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-sm ${segment.fill}`} />
                  <span>
                    {segment.label} · <span className="tabular-nums">{formatNumber(segment.userCount)}</span>
                  </span>
                </dt>
                <dd className="mt-0.5">{segment.summary}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  );
}
