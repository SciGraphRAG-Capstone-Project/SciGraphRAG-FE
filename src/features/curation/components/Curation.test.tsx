import { ConfigProvider } from 'antd';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { ReviewQueue } from './ReviewQueue';
import { ReviewDetail } from './ReviewDetail';
import { PreviewProjectProvider } from '@/entities/project';

function renderCuration(path = '/curation', showNavigation = false) {
  render(
    <ConfigProvider virtual={false} theme={{ token: { motion: false } }}>
      <MemoryRouter initialEntries={[path]}>
        {showNavigation && <Link to="/curation/review/evidence-relation">Open next review</Link>}
        <PreviewProjectProvider>
          <Routes>
            <Route path="/curation" element={<ReviewQueue />} />
            <Route path="/curation/review/:id" element={<ReviewDetail />} />
          </Routes>
        </PreviewProjectProvider>
      </MemoryRouter>
    </ConfigProvider>,
  );
}

async function selectOption(label: string, value: string) {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
  fireEvent.click(await screen.findByText(value, { selector: '.ant-select-item-option-content' }));
}

async function readyForm() {
  await waitFor(() => expect(screen.getByLabelText('Canonical name')).not.toHaveValue(''));
}

describe('curation review queue', () => {
  it('searches issues and combines issue type, status, and corpus filters', async () => {
    renderCuration();
    expect(screen.getByText('Project role · Curator')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'RAG ↔ Retrieval-Augmented Generation' }),
    ).toHaveAttribute('href', '/curation/review/rag-alias');
    fireEvent.change(screen.getByLabelText('Search review issues'), { target: { value: 'RAG' } });
    expect(
      screen.getByRole('link', { name: 'RAG ↔ Retrieval-Augmented Generation' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Evidence graph → Answer traceability' }),
    ).not.toBeInTheDocument();
    await selectOption('Issue type', 'Relation review');
    expect(screen.getByText('No review issues match these filters.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search review issues'), { target: { value: '' } });
    expect(
      screen.getByRole('link', { name: 'Evidence graph → Answer traceability' }),
    ).toBeInTheDocument();
    await selectOption('Review status', 'Open');
    expect(screen.getByText('No review issues match these filters.')).toBeInTheDocument();
    await selectOption('Issue type', 'All issue types');
    await selectOption('Review corpus', 'Evaluation methods');
    expect(screen.getByText('No review issues match these filters.')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Source passages ↔ Supporting passages' }),
    ).not.toBeInTheDocument();
    await selectOption('Review corpus', 'Scientific question answering');
    expect(
      screen.getByRole('link', { name: 'Source passages ↔ Supporting passages' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'RAG ↔ Retrieval-Augmented Generation' }),
    ).toBeInTheDocument();
  });
});

describe('curation review detail', () => {
  it('compares source evidence and validates a merge proposal without changing the review', async () => {
    renderCuration('/curation/review/rag-alias');
    await readyForm();
    expect(screen.getByRole('heading', { name: 'RAG' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Retrieval-Augmented Generation' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Entity Resolution in Cross-Paper Literature Analysis'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Grounded Retrieval for Scientific Question Answering'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Merge entities/ }));
    expect(
      await screen.findByText('Explain how the source passages support your decision.'),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Canonical name'), {
      target: { value: 'Retrieval-Augmented Generation (RAG)' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: /^Aliases/ }), {
      target: { value: 'RAG' },
    });
    fireEvent.change(screen.getByLabelText('Decision reason'), {
      target: { value: 'Both mentions describe the same method in the source context.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Merge entities/ }));
    const confirmation = await screen.findByRole('dialog');
    expect(within(confirmation).getByText('Confirm merge entities')).toBeInTheDocument();
    expect(
      within(confirmation).getByText('Retrieval-Augmented Generation (RAG)'),
    ).toBeInTheDocument();
    expect(
      within(confirmation).getByText(
        'Both mentions describe the same method in the source context.',
      ),
    ).toBeInTheDocument();
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Preview decision' }));
    expect(await screen.findByText('Preview only. No review was submitted.')).toBeInTheDocument();
    expect(screen.getByText('Open', { selector: '.ant-tag' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Decision reason'), {
      target: { value: 'A revised reason needs a new preview.' },
    });
    expect(screen.queryByText('Preview only. No review was submitted.')).not.toBeInTheDocument();
  });

  it('resets fields and preview feedback when navigating directly to a different review', async () => {
    renderCuration('/curation/review/rag-alias', true);
    await readyForm();
    fireEvent.change(screen.getByLabelText('Canonical name'), {
      target: { value: 'An unfinished canonical name' },
    });
    fireEvent.change(screen.getByLabelText('Decision reason'), {
      target: { value: 'This reason applies only to the alias issue.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    const confirmation = await screen.findByRole('dialog');
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Preview decision' }));
    expect(await screen.findByText('Preview only. No review was submitted.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('link', { name: 'Open next review' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Source concept')).toHaveValue('Evidence graph'),
    );
    expect(screen.queryByLabelText('Canonical name')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Target concept')).toHaveValue('Answer traceability');
    expect(screen.getByLabelText('Decision reason')).toHaveValue('');
    expect(screen.queryByText('Preview only. No review was submitted.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Merge entities/ })).not.toBeInTheDocument();
  });

  it('supports cancelling a relation correction while preserving the proposal fields', async () => {
    renderCuration('/curation/review/evidence-relation');
    await waitFor(() => expect(screen.getByLabelText('Source concept')).not.toHaveValue(''));
    expect(screen.queryByRole('button', { name: /Merge entities/ })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Decision reason'), {
      target: { value: 'Keep the relation limited to the scope described by the passage.' },
    });
    fireEvent.change(screen.getByLabelText('Relation type'), { target: { value: 'preserves' } });
    await selectOption('Relation direction', 'Target → Source');
    fireEvent.click(screen.getByRole('button', { name: 'Correct relation' }));
    const confirmation = await screen.findByRole('dialog');
    expect(within(confirmation).getByText('Confirm correct relation')).toBeInTheDocument();
    expect(
      within(confirmation).getByText('Answer traceability → Evidence graph'),
    ).toBeInTheDocument();
    expect(within(confirmation).getByText('preserves')).toBeInTheDocument();
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByText('Preview only. No review was submitted.')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Decision reason')).toHaveValue(
      'Keep the relation limited to the scope described by the passage.',
    );
  });

  it.each(['Approve', 'Reject'])(
    'previews %s with an explicit reason and no server submission',
    async (action) => {
      renderCuration('/curation/review/rag-alias');
      await readyForm();
      fireEvent.change(screen.getByRole('textbox', { name: /^Aliases/ }), {
        target: { value: '' },
      });
      fireEvent.change(screen.getByLabelText('Decision reason'), {
        target: { value: 'A sample decision grounded in the displayed passages.' },
      });
      fireEvent.click(screen.getByRole('button', { name: action }));
      const confirmation = await screen.findByRole('dialog');
      expect(within(confirmation).getByText(`Confirm ${action.toLowerCase()}`)).toBeInTheDocument();
      expect(within(confirmation).getByText('None')).toBeInTheDocument();
      fireEvent.click(within(confirmation).getByRole('button', { name: 'Preview decision' }));
      expect(await screen.findByText('Preview only. No review was submitted.')).toBeInTheDocument();
    },
  );

  it('shows a clear fallback for an unknown review identifier', () => {
    renderCuration('/curation/review/missing');
    expect(screen.getByText('Review issue not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to review queue' })).toHaveAttribute(
      'href',
      '/curation',
    );
  });
});
