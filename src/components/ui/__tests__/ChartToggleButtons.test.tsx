// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ChartToggleButtons from '../ChartToggleButtons';

const OPTIONS = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
] as const;

describe('ChartToggleButtons', () => {
  it('renders a labelled segmented control and reports the selected option value', () => {
    const onChange = vi.fn();
    render(<ChartToggleButtons options={[...OPTIONS]} value="daily" onChange={onChange} ariaLabel="Trend granularity" />);
    const control = within(screen.getByLabelText('Trend granularity'));
    expect(control.getAllByRole('button').map(button => button.textContent)).toEqual(['Daily', 'Weekly']);
    fireEvent.click(control.getByRole('button', { name: 'Daily', pressed: true }));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(control.getByRole('button', { name: 'Weekly', pressed: false }));
    expect(onChange).toHaveBeenCalledWith('weekly');
  });
});
