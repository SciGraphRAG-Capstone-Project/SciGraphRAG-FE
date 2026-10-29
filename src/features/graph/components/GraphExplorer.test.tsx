import type { CytoscapeOptions } from 'cytoscape';
import { ConfigProvider } from 'antd';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { GraphExplorer } from './GraphExplorer';
import { MemoryRouter } from 'react-router-dom';

vi.mock('cytoscape', async () => {
  const actual = await vi.importActual<{ default: typeof import('cytoscape') }>('cytoscape');
  return {
    default: (options: CytoscapeOptions) =>
      actual.default({ ...options, headless: true, styleEnabled: false }),
  };
});

test('graph search and accessible concept selection present matching source details', () => {
  render(
    <ConfigProvider virtual={false} theme={{ token: { motion: false } }}>
      <MemoryRouter>
        <GraphExplorer />
      </MemoryRouter>
    </ConfigProvider>,
  );
  const details = screen.getByRole('complementary', { name: 'Graph selection details' });
  expect(
    within(details).getByText('Entity Resolution in Cross-Paper Literature Analysis'),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'RAG' }));
  expect(screen.getByRole('button', { name: 'RAG' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: 'Entity resolution' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  expect(
    within(details).getByRole('heading', { name: 'Retrieval-Augmented Generation' }),
  ).toBeInTheDocument();
  fireEvent.change(screen.getByRole('textbox', { name: 'Search concepts' }), {
    target: { value: 'traceability' },
  });
  fireEvent.keyDown(screen.getByRole('textbox', { name: 'Search concepts' }), {
    key: 'Enter',
    code: 'Enter',
  });
  expect(within(details).getByRole('heading', { name: 'Answer traceability' })).toBeInTheDocument();
  fireEvent.change(screen.getByRole('textbox', { name: 'Search concepts' }), {
    target: { value: 'missing concept' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Find' }));
  expect(screen.getByText('No matching concept. Try “RAG” or “evidence”.')).toBeInTheDocument();
  for (const control of ['Zoom in', 'Zoom out', 'Fit graph'])
    fireEvent.click(screen.getByRole('button', { name: control }));
});

test('graph filters, connection selection and example path can be previewed independently', () => {
  render(
    <ConfigProvider virtual={false} theme={{ token: { motion: false } }}>
      <MemoryRouter>
        <GraphExplorer />
      </MemoryRouter>
    </ConfigProvider>,
  );
  fireEvent.click(screen.getByRole('switch', { name: 'Highlight example path' }));
  expect(screen.queryByText('From terminology to traceable answers')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('switch', { name: 'Highlight example path' }));
  expect(screen.getByText('From terminology to traceable answers')).toBeInTheDocument();
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Concept type' }));
  fireEvent.click(screen.getByRole('option', { name: 'Method' }));
  expect(screen.queryByRole('button', { name: 'Source passages' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Reset graph view' }));
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Inspect a connection' }));
  fireEvent.click(screen.getByRole('option', { name: 'retrieves' }));
  expect(screen.getByText('RELATION DETAILS')).toBeInTheDocument();
  expect(
    within(screen.getByRole('complementary', { name: 'Graph selection details' })).getByText(
      'Grounded Retrieval for Scientific Question Answering',
    ),
  ).toBeInTheDocument();
});
