import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ConfigProvider } from 'antd';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { ResearchWorkspace } from './ResearchWorkspace';
import { SavedResearch } from './SavedResearch';
import { PreviewProjectProvider } from '@/entities/project';

function renderWorkspace(question = 'synthesis') {
  return render(
    <ConfigProvider virtual={false} theme={{ token: { motion: false } }}>
      <MemoryRouter initialEntries={[`/workspace?question=${question}`]}>
        <PreviewProjectProvider>
          <WorkspaceNavigation />
        </PreviewProjectProvider>
      </MemoryRouter>
    </ConfigProvider>,
  );
}

function WorkspaceNavigation() {
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <>
      <button onClick={() => navigate(-1)}>Previous question</button>
      <button onClick={() => navigate(1)}>Next question</button>
      <div data-testid="workspace-location">{location.pathname + location.search}</div>
      <ResearchWorkspace />
    </>
  );
}

function choosePreview(label: string) {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Workspace preview state' }));
  fireEvent.click(screen.getByRole('option', { name: label }));
}

describe('research workspace', () => {
  it('keeps an opened corpus selector focused while the initial question settles', async () => {
    renderWorkspace('concept');
    const corpus = screen.getByRole('combobox', { name: 'Research corpus' });
    act(() => corpus.focus());
    fireEvent.mouseDown(corpus);
    await act(async () => {
      await new Promise<number>((resolve) => requestAnimationFrame(resolve));
    });
    expect(corpus).toHaveFocus();
    expect(corpus).toHaveAttribute('aria-expanded', 'true');
  });

  it('keeps the selected question and browser history in sync', async () => {
    renderWorkspace('concept');
    fireEvent.click(screen.getByRole('button', { name: /How could resolving aliases/ }));
    await waitFor(() =>
      expect(screen.getByTestId('workspace-location')).toHaveTextContent(
        '/workspace?question=multihop',
      ),
    );
    expect(
      screen.getByRole('heading', {
        name: 'Consistent concept names help connect evidence without discarding its origin.',
      }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Previous question' }));
    expect(
      await screen.findByRole('heading', {
        name: 'Retrieval supplies the context. Provenance lets a reader return to it.',
      }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    expect(
      await screen.findByRole('heading', {
        name: 'Consistent concept names help connect evidence without discarding its origin.',
      }),
    ).toBeVisible();
  });

  it('clears the previous answer save marker when another question is submitted', async () => {
    renderWorkspace();
    fireEvent.click(screen.getByRole('button', { name: 'Save answer' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Research question' }), {
      target: { value: 'What supports this explanation?' },
    });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Send question' })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Send question' }));
    expect(await screen.findByText(/No AI request has been sent/)).toBeVisible();
    choosePreview('Answer');
    expect(screen.getByRole('button', { name: 'Save answer' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Unsave answer' })).not.toBeInTheDocument();
  });

  it('opens the cited passage and switches back to Passage when a path source is selected', async () => {
    renderWorkspace();
    fireEvent.click(screen.getAllByRole('button', { name: 'Open reference 2' })[0]);
    const evidence = await screen.findByRole('region', { name: 'Supporting evidence' });
    expect(
      within(evidence).getByRole('heading', {
        name: 'Connecting Scientific Concepts through Evidence Graphs',
      }),
    ).toBeVisible();
    expect(within(evidence).getByText(/Page 8/)).toBeVisible();
    expect(
      within(evidence).getByText(/connectivity alone did not establish causation/),
    ).toBeVisible();
    fireEvent.click(within(evidence).getByRole('tab', { name: 'Supporting path' }));
    fireEvent.click(within(evidence).getAllByRole('button', { name: /View source \[1\]/ })[0]);
    expect(within(evidence).getByRole('tab', { name: 'Passage' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(
      within(evidence).getByRole('heading', {
        name: 'Grounded Retrieval for Scientific Question Answering',
      }),
    ).toBeVisible();
    expect(within(evidence).getByText(/Page 6/)).toBeVisible();
    fireEvent.click(within(evidence).getByRole('button', { name: 'Close evidence' }));
    expect(screen.queryByRole('region', { name: 'Supporting evidence' })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Source inspection' })).not.toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole('button', { name: /Inspect sources/ }));
    const drawer = await screen.findByRole('dialog', { name: 'Source inspection' });
    fireEvent.click(within(drawer).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('region', { name: 'Supporting evidence' })).not.toBeInTheDocument();
  });

  it('keeps a submitted question visible without fabricating an answer', async () => {
    renderWorkspace();
    fireEvent.click(screen.getByRole('button', { name: 'New question' }));
    expect(
      screen.getByRole('heading', { name: /What would you like to understand/ }),
    ).toBeVisible();
    const send = screen.getByRole('button', { name: 'Send question' });
    expect(send).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Research question' }), {
      target: { value: 'Which passages support this claim?' },
    });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Send question' })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Send question' }));
    expect(
      await screen.findByRole('heading', { name: 'Which passages support this claim?' }),
    ).toBeVisible();
    expect(screen.getByText(/No AI request has been sent/)).toBeVisible();
    expect(screen.queryByText('Prepared example')).not.toBeInTheDocument();
    choosePreview('Error');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('heading', { name: 'Which passages support this claim?' }),
    ).toBeVisible();
    expect(screen.getByText(/No AI request has been sent/)).toBeVisible();
    expect(screen.queryByText('Prepared example')).not.toBeInTheDocument();
    choosePreview('Answer');
    expect(
      screen.getByRole('heading', {
        name: 'How do retrieval and evidence graphs make scientific answers easier to verify?',
      }),
    ).toBeVisible();
    expect(screen.getByText('Prepared example')).toBeVisible();
    expect(
      screen.queryByRole('heading', { name: 'Which passages support this claim?' }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /How could resolving aliases/ }));
    expect(
      await screen.findByRole('heading', {
        name: 'Consistent concept names help connect evidence without discarding its origin.',
      }),
    ).toBeVisible();
  });

  it('opens saved question context, shows honest save feedback, and navigates history', async () => {
    renderWorkspace('concept');
    expect(
      screen.getByRole('heading', {
        name: 'Retrieval supplies the context. Provenance lets a reader return to it.',
      }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Save answer' }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'This preview does not store saved research.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Unsave answer' }));
    expect(screen.queryByText(/Marked for this view/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Conversation history' }));
    let history = await screen.findByRole('dialog', { name: 'Conversation history' });
    fireEvent.click(within(history).getByRole('button', { name: 'Close' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Conversation history' }),
      ).not.toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Conversation history' }));
    history = await screen.findByRole('dialog', { name: 'Conversation history' });
    fireEvent.click(within(history).getByRole('button', { name: /How could resolving aliases/ }));
    expect(
      await screen.findByRole('heading', {
        name: 'Consistent concept names help connect evidence without discarding its origin.',
      }),
    ).toBeVisible();
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Conversation history' }),
      ).not.toBeInTheDocument(),
    );
  });

  it('previews loading and a recoverable error', () => {
    renderWorkspace();
    choosePreview('Loading');
    expect(screen.getByRole('status', { name: 'Loading answer' })).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Research question' })).toBeDisabled();
    choosePreview('Error');
    expect(screen.getByText('The answer could not be loaded')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Prepared example')).toBeVisible();
  });

  it('handles an unknown saved question and previews insufficient source evidence', () => {
    renderWorkspace('unknown');
    expect(
      screen.getByRole('heading', {
        name: 'How do retrieval and evidence graphs make scientific answers easier to verify?',
      }),
    ).toBeVisible();
    choosePreview('Insufficient evidence');
    expect(screen.getByText(/selected evidence is not sufficient/)).toBeVisible();
    fireEvent.click(
      screen.getByRole('button', { name: /What connects RAG with source provenance/ }),
    );
    expect(screen.getByText('Prepared example')).toBeVisible();
  });

  it('respects the composer Enter and Shift+Enter controls', async () => {
    renderWorkspace();
    const input = screen.getByRole('textbox', { name: 'Research question' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.queryByText(/No AI request has been sent/)).not.toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'Which sources support this path?' } });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Send question' })).toBeEnabled(),
    );
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true });
    expect(
      screen.queryByRole('heading', { name: 'Which sources support this path?' }),
    ).not.toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(input).toHaveValue('Which sources support this path?');
    expect(
      screen.queryByRole('heading', { name: 'Which sources support this path?' }),
    ).not.toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(
      await screen.findByRole('heading', { name: 'Which sources support this path?' }),
    ).toBeVisible();
  });
});

it('filters prepared saved questions and links to the correct question context', () => {
  render(
    <ConfigProvider virtual={false} theme={{ token: { motion: false } }}>
      <MemoryRouter>
        <SavedResearch />
      </MemoryRouter>
    </ConfigProvider>,
  );
  const search = screen.getByRole('textbox', { name: 'Search saved research' });
  fireEvent.change(search, { target: { value: 'aliases' } });
  expect(screen.getAllByRole('article')).toHaveLength(1);
  expect(screen.getByRole('link', { name: /Open saved question/ })).toHaveAttribute(
    'href',
    '/workspace?question=multihop',
  );
  fireEvent.change(search, { target: { value: '' } });
  expect(screen.getAllByRole('article')).toHaveLength(3);
  fireEvent.change(search, { target: { value: 'no matching question' } });
  expect(screen.getByText('No saved questions match your search')).toBeVisible();
});
