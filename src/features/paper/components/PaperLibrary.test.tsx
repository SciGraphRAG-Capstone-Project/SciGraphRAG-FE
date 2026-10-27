import { ConfigProvider } from 'antd';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { PaperLibrary } from './PaperLibrary';
import { MemoryRouter } from 'react-router-dom';
import { PreviewProjectProvider } from '@/entities/project';
import { PreviewCorpusProvider } from '@/entities/corpus';

function renderLibrary() {
  render(
    <ConfigProvider virtual={false} theme={{ token: { motion: false } }}>
      <MemoryRouter>
        <PreviewProjectProvider>
          <PreviewCorpusProvider>
            <PaperLibrary />
          </PreviewCorpusProvider>
        </PreviewProjectProvider>
      </MemoryRouter>
    </ConfigProvider>,
  );
}

describe('PaperLibrary', () => {
  it('searches paper titles, authors, and years and offers a useful empty state', async () => {
    renderLibrary();
    const search = screen.getByRole('searchbox', { name: 'Search papers' });
    fireEvent.change(search, { target: { value: 'R. Smith' } });
    expect(
      screen.getByRole('button', { name: 'Entity Resolution in Cross-Paper Literature Analysis' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: 'Grounded Retrieval for Scientific Question Answering',
      }),
    ).not.toBeInTheDocument();
    fireEvent.change(search, { target: { value: '2026' } });
    expect(
      screen.getByRole('button', { name: 'Evaluating Multi-hop Evidence in Research Collections' }),
    ).toBeInTheDocument();
    fireEvent.change(search, { target: { value: '' } });
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Library corpus' }));
    fireEvent.click(
      await screen.findByText('Evaluation methods', {
        selector: '.ant-select-item-option-content',
      }),
    );
    expect(screen.getByText('2 papers')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: 'Entity Resolution in Cross-Paper Literature Analysis',
      }),
    ).not.toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'no matching paper' } });
    expect(screen.getByText('No papers found')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText('5 papers')).toBeInTheDocument();
  });

  it('opens source metadata and the original illustrative passage', async () => {
    renderLibrary();
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Connecting Scientific Concepts through Evidence Graphs',
      }),
    );
    const drawer = await screen.findByRole('dialog');
    expect(
      within(drawer).getByRole('heading', {
        name: 'Connecting Scientific Concepts through Evidence Graphs',
      }),
    ).toBeInTheDocument();
    expect(within(drawer).getByText('Page 8')).toBeInTheDocument();
    expect(
      within(drawer).getByText(/connectivity alone did not establish causation/),
    ).toBeInTheDocument();
    expect(
      within(drawer).getByText('Illustrative passage, not a quotation from a published paper.'),
    ).toBeInTheDocument();
  });

  it('explains failed and processing documents without inventing an evidence preview', async () => {
    renderLibrary();
    fireEvent.click(
      screen.getByRole('button', { name: 'A Survey of Scientific Document Understanding' }),
    );
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByText('A readable document is needed')).toBeInTheDocument();
    expect(within(drawer).getByText(/provide a readable replacement/)).toBeInTheDocument();
    expect(within(drawer).queryByText('Source preview')).not.toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Close' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Evaluating Multi-hop Evidence in Research Collections' }),
    );
    const processing = await screen.findByRole('dialog');
    expect(within(processing).getByText('Evidence is being prepared')).toBeInTheDocument();
    expect(within(processing).queryByText('Source preview')).not.toBeInTheDocument();
  });

  it('previews an arXiv import with validation and without claiming an actual import', async () => {
    renderLibrary();
    fireEvent.click(screen.getByRole('button', { name: /Add papers/ }));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(/does not upload, fetch, or process papers/),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Preview import' })).toBeDisabled();
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: 'Import method' }));
    fireEvent.click(
      screen.getByText('Import from arXiv', { selector: '.ant-select-item-option-content' }),
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Preview import' }));
    expect(await screen.findByText('Enter an arXiv identifier to preview.')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('arXiv identifier'), {
      target: { value: '2601.01234' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Preview import' }));
    expect(
      await screen.findByText(
        'Import preview for arXiv 2601.01234. Nothing was fetched or added to your library.',
      ),
    ).toBeInTheDocument();
  });

  it('normalizes pasted identifiers and clears an outdated import preview when the input changes', async () => {
    renderLibrary();
    fireEvent.click(screen.getByRole('button', { name: /Add papers/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: 'Import method' }));
    fireEvent.click(
      screen.getByText('Import from arXiv', { selector: '.ant-select-item-option-content' }),
    );
    const identifier = within(dialog).getByLabelText('arXiv identifier');
    fireEvent.change(identifier, { target: { value: '2601.01234' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Preview import' }));
    expect(await within(dialog).findByText('Sample import preview')).toBeInTheDocument();
    fireEvent.change(identifier, { target: { value: ' 2602.01234v2 ' } });
    expect(within(dialog).queryByText('Sample import preview')).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Preview import' }));
    expect(
      await within(dialog).findByText(
        'Import preview for arXiv 2602.01234v2. Nothing was fetched or added to your library.',
      ),
    ).toBeInTheDocument();
  });
});
