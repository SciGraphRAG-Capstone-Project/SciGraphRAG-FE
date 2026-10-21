import type { ReactNode } from 'react';
import { ConfigProvider } from 'antd';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Settings, SystemMonitor, UserManagement } from '../index';

function renderAdmin(screen: ReactNode) {
  render(
    <ConfigProvider virtual={false} theme={{ token: { motion: false } }}>
      {screen}
    </ConfigProvider>,
  );
}

describe('User management', () => {
  it('searches sample names, email addresses, and roles with a useful empty state', () => {
    renderAdmin(<UserManagement />);
    const search = screen.getByRole('textbox', { name: 'Search users' });
    expect(screen.getByText('5 accounts')).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'Mira' } });
    expect(screen.getByRole('button', { name: 'Edit Mira Chen' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Alex Lee' })).not.toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'alex.lee@example.com' } });
    expect(screen.getByRole('button', { name: 'Edit Alex Lee' })).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'ADMIN' } });
    expect(screen.getByText('1 accounts')).toBeInTheDocument();
    fireEvent.change(search, { target: { value: ' Administrator ' } });
    expect(screen.getByText('1 accounts')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit Alex Lee' })).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'unmatched account' } });
    expect(screen.getByText('No accounts match your search')).toBeInTheDocument();
  });

  it('validates an administrative reason and previews edits without updating an account', async () => {
    renderAdmin(<UserManagement />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit Mira Chen' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit user' });
    const reason = await within(dialog).findByRole('textbox', { name: 'Reason for change' });
    const submit = within(dialog).getByRole('button', { name: 'Preview changes' });
    fireEvent.submit(submit.closest('form')!);
    expect(await within(dialog).findByText('Enter a reason for this change.')).toBeInTheDocument();
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: 'Account role' }));
    fireEvent.click(
      await screen.findByText('Administrator', { selector: '.ant-select-item-option-content' }),
    );
    expect(screen.queryByRole('option', { name: 'Curator' })).not.toBeInTheDocument();
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: 'Account status' }));
    fireEvent.click(
      await screen.findByText('Suspended', { selector: '.ant-select-item-option-content' }),
    );
    fireEvent.change(reason, { target: { value: 'Review the intended account access change.' } });
    await waitFor(() =>
      expect(within(dialog).queryByText('Enter a reason for this change.')).not.toBeInTheDocument(),
    );
    fireEvent.submit(submit.closest('form')!);
    expect(
      await within(dialog).findByText('Preview only. No user was updated.'),
    ).toBeInTheDocument();
    fireEvent.change(reason, { target: { value: 'A revised preview reason.' } });
    expect(
      within(dialog).queryByText('Preview only. No user was updated.'),
    ).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const userRow = screen.getByRole('row', { name: /Mira Chen/ });
    expect(within(userRow).getByText('Researcher')).toBeInTheDocument();
    expect(within(userRow).getByText('Active')).toBeInTheDocument();
  });

  it('resets an unfinished edit when another account is opened', async () => {
    renderAdmin(<UserManagement />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit Alex Lee' }));
    let dialog = await screen.findByRole('dialog', { name: 'Edit user' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Reason for change' }), {
      target: { value: 'An unfinished reason.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Edit Jonas Weber' }));
    dialog = await screen.findByRole('dialog', { name: 'Edit user' });
    expect(within(dialog).getByText('jonas.weber@example.com')).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox', { name: 'Reason for change' })).toHaveValue('');
  });
});

describe('System monitor', () => {
  it('presents progress and safe failure details without offering live job actions', async () => {
    renderAdmin(<SystemMonitor />);
    expect(screen.getByText('One sample job needs attention')).toBeInTheDocument();
    expect(screen.getByText('Static preview · progress does not update')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Details for JOB-1040' }));
    let drawer = await screen.findByRole('dialog', { name: 'Job details' });
    expect(within(drawer).getByText('PDF could not be read')).toBeInTheDocument();
    expect(
      within(drawer).getByText(/No readable text was found in the sample PDF/),
    ).toBeInTheDocument();
    expect(within(drawer).getByText('Scientific discovery')).toBeInTheDocument();
    expect(within(drawer).queryByRole('button', { name: /Retry|Cancel/ })).not.toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Details for JOB-1039' }));
    drawer = await screen.findByRole('dialog', { name: 'Job details' });
    expect(within(drawer).getByText('Illustrative processing record')).toBeInTheDocument();
    expect(within(drawer).getByText('Completed')).toBeInTheDocument();
    expect(within(drawer).queryByText('PDF could not be read')).not.toBeInTheDocument();
  });
});

describe('Settings', () => {
  it('validates workspace preferences and provides honest preview feedback', async () => {
    renderAdmin(<Settings />);
    const name = screen.getByRole('textbox', { name: 'Workspace name' });
    const submit = screen.getByRole('button', { name: 'Preview preferences' });
    fireEvent.change(name, { target: { value: '   ' } });
    fireEvent.submit(submit.closest('form')!);
    expect(await screen.findByText('Enter a workspace name.')).toBeInTheDocument();
    expect(screen.queryByText('Preview only. Settings were not saved.')).not.toBeInTheDocument();
    fireEvent.change(name, { target: { value: 'Literature research' } });
    await waitFor(() =>
      expect(screen.queryByText('Enter a workspace name.')).not.toBeInTheDocument(),
    );
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Appearance preference' }));
    fireEvent.click(
      await screen.findByText('Dark', { selector: '.ant-select-item-option-content' }),
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Author and year' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Processing notifications' }));
    fireEvent.submit(submit.closest('form')!);
    expect(await screen.findByText('Preview only. Settings were not saved.')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Author and year' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Processing notifications' })).not.toBeChecked();
    fireEvent.change(name, { target: { value: 'Another preview' } });
    expect(screen.queryByText('Preview only. Settings were not saved.')).not.toBeInTheDocument();
  });

  it('keeps technical configuration collapsed and read only', async () => {
    renderAdmin(<Settings />);
    expect(
      screen.queryByRole('textbox', { name: 'Gateway origin · example' }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Advanced configuration/ }));
    const origin = await screen.findByRole('textbox', { name: 'Gateway origin · example' });
    expect(origin).toHaveValue('http://localhost:8080');
    expect(origin).toHaveAttribute('readonly');
    expect(screen.getByText(/does not change application connections/)).toBeInTheDocument();
  });
});
