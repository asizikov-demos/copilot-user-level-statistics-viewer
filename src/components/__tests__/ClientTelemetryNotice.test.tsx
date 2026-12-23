// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeAggregatedMetrics } from '../../__tests__/factories/aggregatedMetrics';
import {
  CLIENT_TELEMETRY_ANNOUNCEMENT_URL,
  type ClientTelemetryWarning,
} from '../../domain/calculators/clientTelemetryCalculator';
import { selectClientVersionsReadModel } from '../../read-models/clients';
import ClientTelemetryNotice from '../ClientTelemetryNotice';
import FleetHealthView from '../features/client-versions/FleetHealthView';

function makeWarning(overrides: Partial<ClientTelemetryWarning> = {}): ClientTelemetryWarning {
  return {
    ide: 'vscode',
    version: '1.138.0',
    versionKind: 'ide',
    userCount: 1,
    action: 'upgrade',
    recommendation: 'Update VS Code to 1.139.0 or later.',
    ...overrides,
  };
}

const noticeName = 'Historical client version guidance';
const queryNotice = () => screen.queryByRole('region', { name: noticeName });

describe('client telemetry notice', () => {
  afterEach(cleanup);

  it('shows historical versions, upgrade guidance, uncertainty, and the announcement', () => {
    render(<ClientTelemetryNotice warnings={[makeWarning()]} />);

    const notice = within(screen.getByRole('region', { name: noticeName }));
    const warning = notice.getByRole('listitem');
    expect(within(warning).getByText('VS Code IDE 1.138.0')).toBeTruthy();
    expect(notice.getByText('October version inference, not API-confirmed reporting issues').tagName).toBe('P');
    expect(notice.queryAllByRole('heading')).toHaveLength(0);
    expect(warning.textContent).toContain('(1 user)');
    expect(warning.textContent).toContain('Update VS Code to 1.139.0 or later.');
    expect(notice.getByText(/not proof of a current installation or telemetry loss/)).toBeTruthy();
    const link = notice.getByRole('link', { name: /Read the GitHub announcement/ });
    expect(link.getAttribute('href')).toBe(CLIENT_TELEMETRY_ANNOUNCEMENT_URL);
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('renders nothing when there are no detected risks', () => {
    const { container } = render(<ClientTelemetryNotice warnings={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('discloses three observed versions initially and expands to show all', () => {
    const warnings = ['1.135.0', '1.136.0', '1.137.0', '1.138.0'].map(version => makeWarning({ version }));
    render(<ClientTelemetryNotice warnings={warnings} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { expanded: false }));
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { expanded: true }));
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });

  it('keeps October inference separate as disclosed historical guidance for older exports', () => {
    const metrics = makeAggregatedMetrics({ clients: { telemetryWarnings: [makeWarning()] } });
    render(<FleetHealthView model={selectClientVersionsReadModel(metrics)} onUserClick={vi.fn()} />);

    const disclosure = screen.getByText('Historical October guidance for older exports');
    expect(disclosure.closest('details')?.open).toBe(false);
    const notice = screen.getByRole('region', { name: noticeName });
    expect(within(notice).getByText('October version inference, not API-confirmed reporting issues')).toBeTruthy();
    const healthSection = document.getElementById('client-version-health')!;
    expect(healthSection.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('does not show October upgrade inference when API signals are reported', () => {
    const defaults = makeAggregatedMetrics();
    const metrics = makeAggregatedMetrics({
      clients: {
        telemetryWarnings: [makeWarning()],
        reportingQuality: {
          ...defaults.clients.reportingQuality,
          summary: {
            recordCount: 1, telemetryReportedRecords: 1, requirementsReportedRecords: 0,
            missingTelemetryUsers: 1, belowMinimumUsers: null,
          },
        },
      },
    });
    render(<FleetHealthView model={selectClientVersionsReadModel(metrics)} onUserClick={vi.fn()} />);
    expect(screen.getAllByText(/Users missing client telemetry/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Historical October guidance/)).toBeNull();
    expect(screen.queryByText(/Update VS Code to/)).toBeNull();
    expect(queryNotice()).toBeNull();
    expect(screen.getByText(/An outdated version is not proof/)).toBeTruthy();
  });
});
