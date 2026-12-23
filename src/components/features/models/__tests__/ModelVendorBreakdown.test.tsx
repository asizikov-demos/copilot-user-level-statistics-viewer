// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import ModelVendorBreakdown from '../ModelVendorBreakdown';

afterEach(cleanup);

describe('ModelVendorBreakdown', () => {
  it('renders vendor summaries with exact distinct-user counts', () => {
    render(
      <ModelVendorBreakdown
        vendorTables={[
          {
            vendor: 'GitHub',
            users: 2,
            interactions: 12,
            sharePercentage: 60,
            rows: [
              {
                model: 'raptor-mini',
                displayName: 'Raptor Mini',
                interactions: 7,
                sharePercentage: 35,
                users: 2,
              },
              {
                model: 'goldeneye',
                displayName: 'Goldeneye',
                interactions: 5,
                sharePercentage: 25,
                users: 1,
              },
            ],
          },
        ]}
      />
    );

    expect(screen.getByRole('heading', { name: 'Models by Vendor' })).toBeTruthy();
    const vendor = screen.getByRole('button', { name: /^GitHub/ });
    expect(vendor.textContent).toContain('2 models');
    expect(vendor.textContent).toContain('12 interactions');
    expect(vendor.textContent).toContain('60.0%');
    expect(vendor.textContent).toContain('2 unique users');
  });

  it('renders nothing without vendor data', () => {
    const { container } = render(<ModelVendorBreakdown vendorTables={[]} />);
    expect(container.childElementCount).toBe(0);
  });
});
