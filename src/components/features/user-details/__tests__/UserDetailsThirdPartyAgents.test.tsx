// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NavigationProvider } from '../../../../state/NavigationContext';
import UserDetailsView from '../UserDetailsView';
import { makeAgentActivity, makeUserDetails, makeUserDetailsViewModel } from './helpers/userDetailsFixtures';
import type { ThirdPartyAgentActivity } from '../../../../types/agentActivity';

vi.mock('react-chartjs-2', () => ({
  Bar: () => null,
  Line: () => null,
  Pie: () => null,
  Doughnut: () => null,
  Radar: () => null,
}));

function profile(activity?: ThirdPartyAgentActivity, nativeActivity = true) {
  const model = makeUserDetailsViewModel({
    userDetails: makeUserDetails({
      thirdPartyAgentActivity: activity,
      agentActivity: nativeActivity
        ? makeAgentActivity({ cli: { sessions: 1, userInputs: 1, requests: 1 } })
        : makeAgentActivity(),
    }),
  });
  render(<NavigationProvider><UserDetailsView model={model} /></NavigationProvider>);
}

afterEach(cleanup);

// Section ids are the in-page navigation targets (`#user-details-...` links), so they are user-observable anchors.
function section(id: string) {
  return document.getElementById(id);
}

function precedes(first: Element, second: Element) {
  return Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
}

const activity: ThirdPartyAgentActivity = {
  agents: [{ id: '1', name: 'Claude', interactions: 3 }],
  daily: [{ date: '2024-01-15', interactions: { '1': 3 } }],
};

describe('user profile third-party agent activity', () => {
  it('places usage summary below the activity overview and before later activity sections', () => {
    profile(activity);
    const overview = section('user-details-overview')!;
    const summary = section('user-details-summary')!;
    const aiCredits = section('user-details-ai-credits')!;
    const native = section('user-details-agent-activity')!;
    const thirdParty = section('user-details-third-party-agent-activity')!;
    expect(overview).toBeTruthy();
    expect(precedes(overview, summary)).toBe(true);
    expect(precedes(summary, aiCredits)).toBe(true);
    expect(native).toBeTruthy();
    expect(precedes(summary, native)).toBe(true);
    expect(precedes(native, thirdParty)).toBe(true);
    expect(screen.getByRole('heading', { name: 'Daily third-party agent activity' })).toBeTruthy();
  });

  it('hides the chart when the user has no third-party entries', () => {
    profile();
    expect(section('user-details-third-party-agent-activity')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Daily third-party agent activity' })).toBeNull();
  });

  it('shows third-party activity even without native agent activity', () => {
    profile(activity, false);
    expect(screen.getByRole('heading', { name: 'Daily third-party agent activity' })).toBeTruthy();
    expect(section('user-details-agent-activity')).toBeNull();
  });
});
