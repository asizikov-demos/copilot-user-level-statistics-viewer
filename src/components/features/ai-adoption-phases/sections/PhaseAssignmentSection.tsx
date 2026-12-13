import { phaseDefinitions } from '../../../../domain/aiAdoptionPhases';
import AiAdoptionPhaseLabel from '../AiAdoptionPhaseLabel';

interface PhaseAssignmentSectionProps {
  sectionId: string;
  versions: string[];
}

export function PhaseAssignmentSection({ sectionId, versions }: PhaseAssignmentSectionProps) {
  return (
    <div id={sectionId} className="bg-default rounded-md border border-default scroll-mt-28">
      <div className="px-6 py-4 border-b border-default">
        <h3 className="text-lg font-semibold text-default">How phases are assigned</h3>
        <p className="mt-1 text-sm text-muted">
          Each user’s activity for the whole report is grouped under their latest reported phase.
        </p>
      </div>
      {versions.length === 0 && <p className="px-6 py-5 text-muted">No phase version was reported.</p>}
      {versions.map(version => {
        const definitions = phaseDefinitions(version);
        const url = version === 'v2'
          ? 'https://blog.github.com/changelog/2026-12-11-two-fixes-to-copilot-usage-reporting-ga/#coming-in-january'
          : 'https://github.blog/changelog/2026-05-29-copilot-usage-metrics-api-adds-cohorts-for-ai-adoption/#whats-new';
        return (
          <div key={version} className="px-6 py-5">
            <h4 className="mb-3 font-semibold text-default">Phase definitions ({version})</h4>
            {definitions.length === 0 ? (
              <p className="text-muted">Definitions are unavailable for this version. Labels come from the report.</p>
            ) : (
              <>
                <dl className="space-y-3">
                  {definitions.map(({ phaseNumber, name, description }) => (
                    <div key={phaseNumber} className="rounded-lg border border-default bg-muted p-4">
                      <dt>
                        <AiAdoptionPhaseLabel phase={{ phase_number: phaseNumber, phase: name, version }} />
                      </dt>
                      <dd className="mt-2 text-sm text-muted">{description}</dd>
                    </div>
                  ))}
                </dl>
                <a href={url} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex text-sm font-medium text-accent hover:underline">
                  Learn more about {version}
                </a>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
