// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MetricTile from '../MetricTile';
import MetricTileIcon from '../icons/MetricTileIcon';

afterEach(cleanup);

describe('MetricTile', () => {
  it('renders decorative accents as neutral, non-interactive groups', () => {
    const { container } = render(
      <MetricTile title="Unique users" value={1234} accent="blue" icon={<MetricTileIcon name="unique-users" />} />
    );
    const tile = screen.getByRole('group', { name: 'Unique users' });

    expect(container.firstElementChild).toBe(tile);
    expect(screen.queryByRole('button')).toBeNull();
    // data-role is the CSS hook that drives tile color; nothing accessible exposes it.
    expect(tile.getAttribute('data-role')).toBe('neutral');
    expect(screen.getByText((1234).toLocaleString())).toBeTruthy();
    // Icons are aria-hidden Octicons; their class is the only signal of which glyph renders.
    const icons = tile.querySelectorAll('svg');
    expect(icons).toHaveLength(1);
    expect(icons[0].classList.contains('octicon-people')).toBe(true);
  });

  it('keeps status accents and renders interactive tiles as buttons with phrasing content', () => {
    render(
      <MetricTile
        title="Outdated plugins"
        value={null}
        subtitle="Needs upgrade"
        accent="red"
        size="md"
        icon={<MetricTileIcon name="plugin-outdated" />}
        onClick={() => undefined}
        interactive
      />
    );
    const tile = screen.getByRole('button', { name: /Outdated plugins/ });

    expect(tile.getAttribute('type')).toBe('button');
    expect(tile.getAttribute('data-role')).toBe('danger');
    expect(tile.getAttribute('data-size')).toBe('md');
    expect(tile.getAttribute('data-interactive')).toBe('true');
    expect(screen.getByText('N/A')).toBeTruthy();
    expect(screen.getByText('Needs upgrade')).toBeTruthy();
    expect(tile.querySelector('svg.octicon-chevron-right')).not.toBeNull();
    // Buttons may only contain phrasing content.
    expect(tile.querySelector('p, div')).toBeNull();
  });

  it('marks disabled tiles without wiring the click handler', () => {
    const onClick = vi.fn();
    render(
      <MetricTile title="Agents" value={2} accent="green" icon={null} onClick={onClick} disabled />
    );
    const tile = screen.getByRole('button', { name: /Agents/ });

    expect(tile.getAttribute('aria-disabled')).toBe('true');
    expect(tile.getAttribute('data-disabled')).toBe('true');
    expect(tile.getAttribute('data-role')).toBe('success');
    fireEvent.click(tile);
    expect(onClick).not.toHaveBeenCalled();
  });
});
