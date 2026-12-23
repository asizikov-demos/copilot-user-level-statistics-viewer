// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import DisclosureSection from '../DisclosureSection';
import ExpandableInlineList from '../ExpandableInlineList';
import InsightsCard from '../InsightsCard';
import SectionHeader from '../SectionHeader';
import StatsCardGroup from '../StatsCardGroup';

afterEach(cleanup);

describe('SectionHeader', () => {
  it('renders a level-two heading, description and back button', () => {
    render(<SectionHeader title="Languages" description="Language usage" onBack={() => undefined} />);

    expect(screen.getByRole('heading', { level: 2, name: 'Languages' })).toBeTruthy();
    expect(screen.getByText('Language usage')).toBeTruthy();
    const back = screen.getByRole('button', { name: 'Back to Overview' });
    // The leading Octicon is aria-hidden; its class is the only signal of which glyph renders.
    expect(back.querySelector('svg.octicon-chevron-left')).not.toBeNull();
  });

  it('omits the back button without a handler', () => {
    render(<SectionHeader title="Languages" />);

    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('InsightsCard', () => {
  it('maps the legacy variant to a semantic role', () => {
    const { container } = render(<InsightsCard title="Insight" variant="green">Body copy</InsightsCard>);
    const card = container.firstElementChild;

    // data-role is the CSS hook that drives card color; nothing accessible exposes it.
    expect(card?.getAttribute('data-role')).toBe('success');
    expect(screen.getByRole('heading', { level: 4, name: 'Insight' })).toBeTruthy();
    expect(card?.querySelector('[aria-hidden="true"] svg.octicon-light-bulb')).not.toBeNull();
    expect(screen.getByText('Body copy')).toBeTruthy();
  });

  it('defaults to the accent role and accepts a custom icon', () => {
    const { container } = render(
      <InsightsCard title="Insight" icon={<svg data-icon="custom" />}>Body</InsightsCard>
    );
    const card = container.firstElementChild;
    const icons = card?.querySelectorAll('svg');

    expect(card?.getAttribute('data-role')).toBe('accent');
    expect(icons).toHaveLength(1);
    expect(icons?.[0].getAttribute('data-icon')).toBe('custom');
  });
});

describe('StatsCardGroup', () => {
  it('renders the configured heading level and string description', () => {
    render(
      <StatsCardGroup
        title="Summary"
        description="Totals"
        headingTag="h4"
        items={['a', 'b']}
        renderItem={(item) => <span>{item}</span>}
      />
    );

    expect(screen.getByRole('heading', { level: 4, name: 'Summary' })).toBeTruthy();
    expect(screen.getByText('Totals')).toBeTruthy();
    expect(screen.getByText('a').nextElementSibling).toBe(screen.getByText('b'));
  });

  it('renders nothing without items', () => {
    const { container } = render(<StatsCardGroup items={[]} renderItem={() => null} />);
    expect(container.firstChild).toBeNull();
  });
});

describe('DisclosureSection', () => {
  it('toggles content and the chevron state', () => {
    render(<DisclosureSection label="Details"><p>Hidden content</p></DisclosureSection>);
    const button = screen.getByRole('button', { name: 'Details', expanded: false });
    const chevron = button.querySelector('svg');
    expect(chevron?.getAttribute('width')).toBe('16');
    expect(chevron?.getAttribute('height')).toBe('16');
    expect(screen.queryByText('Hidden content')).toBeNull();

    fireEvent.click(button);

    expect(button.getAttribute('aria-expanded')).toBe('true');
    // data-expanded is the CSS hook that rotates the aria-hidden chevron.
    expect(button.querySelector('[data-expanded="true"]')).not.toBeNull();
    expect(screen.getByText('Hidden content').tagName).toBe('P');
  });
});

describe('ExpandableInlineList', () => {
  it('renders the toggle as a Primer link button wired to the list', () => {
    render(<ExpandableInlineList items={['a', 'b', 'c', 'd']} initialCount={2} contentId="users" />);
    const content = screen.getByText('a, b...');
    const toggle = screen.getByRole('button', { name: 'Show All 4' });

    expect(content.id).toBe('users');
    expect(toggle.getAttribute('type')).toBe('button');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBe('users');
  });
});
