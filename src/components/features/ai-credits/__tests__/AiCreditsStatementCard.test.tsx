// @vitest-environment jsdom

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import AiCreditsStatementCard from '../AiCreditsStatementCard';
import type { AiCreditsStatement } from '../../../../read-models/aiCreditsStatement';

afterEach(cleanup);

const statement: AiCreditsStatement = {
  activeUsers: 1248,
  usersInPhase: 1152,
  activeUserDays: 13473,
  avgDaysPerUser: 10.8,
  totalAiCreditsUsed: 421200,
  creditsPerUserDay: 31.3,
  monthlyCredits: [
    { key: '2026-08', shortLabel: 'Aug', aiCreditsUsed: 197800 },
    { key: '2026-09', shortLabel: 'Sep', aiCreditsUsed: 223400 },
  ],
  creditsPerActiveUser: 337.5,
  topDecile: { userCount: 125, creditsShare: 58.2 },
};

describe('AiCreditsStatementCard', () => {
  it('shows monthly credits, estimated spend, and the top 10% concentration when credits exist', () => {
    render(<AiCreditsStatementCard statement={statement} />);
    const card = within(screen.getByRole('region', { name: 'AI credits statement' }));

    expect(card.getByText('Aug 197.8K · Sep 223.4K')).toBeTruthy();
    expect(card.getByRole('cell', { name: '$3.38' })).toBeTruthy();
    expect(within(card.getByRole('row', { name: /Estimated AI spend/ })).getByRole('cell', { name: '$4,212.00' })).toBeTruthy();
    expect(card.getByText('Top 10% of users')).toBeTruthy();
    expect(card.getByText('58%')).toBeTruthy();
    expect(card.queryByText(/No AI credit consumption was recorded/)).toBeNull();
  });

  it('shows an empty note instead of the concentration bar without credits', () => {
    render(
      <AiCreditsStatementCard statement={{ ...statement, totalAiCreditsUsed: 0, topDecile: null }} />
    );

    expect(screen.getByText(/No AI credit consumption was recorded/)).toBeTruthy();
    expect(screen.queryByText('Top 10% of users')).toBeNull();
  });
});
