'use client';

import { useId } from 'react';
import { Banner, Button, Link } from '@primer/react';
import {
  CLIENT_TELEMETRY_ANNOUNCEMENT_URL,
  type ClientTelemetryWarning,
} from '../domain/clientTelemetry';
import { formatIDEName } from './icons/IDEIcons';
import { useExpandableList } from '../hooks/useExpandableList';

interface ClientTelemetryNoticeProps {
  warnings: ClientTelemetryWarning[];
}

export default function ClientTelemetryNotice({
  warnings,
}: ClientTelemetryNoticeProps) {
  const listId = useId();
  const { visibleItems, canExpand, isExpanded, toggleExpanded } = useExpandableList(warnings, 3);
  if (warnings.length === 0) return null;

  return (
    <Banner variant="info" aria-label="Historical client version guidance">
      <p data-banner-title="" className="font-semibold">
        October version inference, not API-confirmed reporting issues
      </p>
      <div className="space-y-2">
        <p>
          This older export does not report telemetry or requirements signals. The October announcement
          identifies versions worth verifying, but these observations cannot establish missing telemetry,
          below-minimum components, or a current fault.
        </p>
        <ul id={listId} className="list-disc space-y-1 pl-5">
          {visibleItems.map(warning => (
            <li key={`${warning.ide}-${warning.versionKind}-${warning.version}`}>
              <strong>{formatIDEName(warning.ide)} {warning.versionKind === 'ide' ? 'IDE' : 'plugin'} {warning.version}</strong>
              {` (${warning.userCount} ${warning.userCount === 1 ? 'user' : 'users'})`}
              {' — October guidance (verify applicability): '}
              {warning.recommendation}
            </li>
          ))}
        </ul>
        {canExpand && (
          <Button
            variant="link"
            onClick={toggleExpanded}
            aria-expanded={isExpanded}
            aria-controls={listId}
          >
            {isExpanded ? 'Show less' : `Show all ${warnings.length} versions`}
          </Button>
        )}
        <p>
          Observed versions are historical, not proof of a current installation or telemetry loss.{' '}
          <Link
            inline
            href={CLIENT_TELEMETRY_ANNOUNCEMENT_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            Read the GitHub announcement for details
          </Link>.
        </p>
      </div>
    </Banner>
  );
}
