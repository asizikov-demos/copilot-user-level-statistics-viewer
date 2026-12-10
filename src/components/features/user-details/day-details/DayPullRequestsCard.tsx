'use client';

import React from 'react';
import type { PullRequestTotals } from '../../../../types/metrics';
import { getPullRequestCount } from '../../../../domain/pullRequests';

interface DayPullRequestsCardProps {
  pullRequests: PullRequestTotals;
}

export default function DayPullRequestsCard({ pullRequests }: DayPullRequestsCardProps) {
  const rows = [
    { label: 'Created', value: getPullRequestCount(pullRequests, 'total_created'), detail: `${getPullRequestCount(pullRequests, 'total_created_by_copilot').toLocaleString()} by Copilot` },
    { label: 'Merged', value: getPullRequestCount(pullRequests, 'total_merged'), detail: `${getPullRequestCount(pullRequests, 'total_merged_created_by_copilot').toLocaleString()} created by Copilot` },
    { label: 'Merged with Copilot review', value: getPullRequestCount(pullRequests, 'total_merged_reviewed_by_copilot'), detail: null },
    { label: 'Reviewed', value: getPullRequestCount(pullRequests, 'total_reviewed'), detail: null },
    { label: 'Copilot reviews', value: getPullRequestCount(pullRequests, 'total_reviewed_by_copilot'), detail: null },
  ];

  return (
    <div className="bg-default rounded-md border border-default p-6" data-testid="day-pull-requests">
      <h4 className="text-lg font-semibold text-default mb-1">Pull Requests</h4>
      <p className="text-sm text-muted mb-4">
        Pull requests this user created, merged, and reviewed on this day, and how Copilot was involved.
      </p>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        {rows.map(row => (
          <div key={row.label}>
            <dt className="text-sm font-medium text-muted">{row.label}</dt>
            <dd className="text-2xl font-bold text-default">{row.value.toLocaleString()}</dd>
            {row.detail && <dd className="text-xs text-muted">{row.detail}</dd>}
          </div>
        ))}
      </dl>
    </div>
  );
}
