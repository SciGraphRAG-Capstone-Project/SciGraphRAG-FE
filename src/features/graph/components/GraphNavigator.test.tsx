import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { GraphResult } from '../types';
import { GraphNavigator } from './GraphNavigator';

describe('GraphNavigator', () => {
  it('keeps every entity searchable without mounting every row', () => {
    const data: GraphResult = {
      buildId: 'large-build',
      nodes: Array.from({ length: 1200 }, (_, index) => ({
        id: `entity-${index}`,
        buildId: 'large-build',
        nodeType: 'CONCEPT',
        label: `Entity ${index}`,
      })),
      edges: [],
      truncated: false,
    };
    const onSelect = vi.fn();
    render(<GraphNavigator data={data} onSelect={onSelect} />);

    expect(screen.getAllByRole('button', { name: /^Entity \d+$/ }).length).toBeLessThan(100);
    fireEvent.change(screen.getByRole('textbox', { name: 'Filter graph items' }), {
      target: { value: 'Entity 1199' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Entity 1199' }));
    expect(onSelect).toHaveBeenCalledWith('entities', 'entity-1199', expect.any(HTMLElement));
  });
});
