// Fictional commercial records shared by account and administration previews.
export const demoPlans = [
  {
    id: 'starter',
    name: 'Starter',
    price: 0,
    credits: 100,
    projects: 1,
    papers: 20,
    members: 2,
    description: 'A focused space to begin exploring.',
    features: [
      '1 active research project',
      '20 papers per project',
      '2 project members',
      '100 sample AI credits',
    ],
  },
  {
    id: 'research',
    name: 'Research',
    price: 199000,
    credits: 2000,
    projects: 5,
    papers: 200,
    members: 5,
    description: 'More room for connected research.',
    features: [
      '5 active research projects',
      '200 papers per project',
      '5 project members',
      '2,000 sample AI credits',
    ],
  },
  {
    id: 'team',
    name: 'Research team',
    price: 499000,
    credits: 6000,
    projects: 15,
    papers: 500,
    members: 15,
    description: 'Bring a larger research group together.',
    features: [
      '15 active research projects',
      '500 papers per project',
      '15 project members',
      '6,000 sample AI credits',
    ],
  },
];

export const demoPayments = [
  {
    id: 'PAY-1024',
    plan: 'Research',
    amount: 199000,
    date: '24 Oct 2026',
    status: 'Confirmed',
    reference: 'Sample checkout 1024',
  },
  {
    id: 'PAY-1023',
    plan: 'Research team',
    amount: 499000,
    date: '23 Oct 2026',
    status: 'Pending',
    reference: 'Sample checkout 1023',
  },
  {
    id: 'PAY-1022',
    plan: 'Research',
    amount: 199000,
    date: '20 Oct 2026',
    status: 'Cancelled',
    reference: 'Sample checkout 1022',
  },
];

export const demoLedger = [
  {
    id: 'C-014',
    date: '27 Oct 2026 · 09:40',
    type: 'Settlement',
    action: 'Grounded question answering',
    project: 'Connected literature',
    amount: -12,
    status: 'Settled',
    reserved: 20,
    released: 8,
  },
  {
    id: 'C-013',
    date: '26 Oct 2026 · 15:10',
    type: 'Reservation',
    action: 'Candidate graph build',
    project: 'Connected literature',
    amount: -80,
    status: 'Reserved',
    reserved: 80,
    released: 0,
  },
  {
    id: 'C-012',
    date: '26 Oct 2026 · 14:20',
    type: 'Release',
    action: 'Failed paper validation',
    project: 'Connected literature',
    amount: 15,
    status: 'Released',
    reserved: 15,
    released: 15,
  },
  {
    id: 'C-011',
    date: '24 Oct 2026 · 11:30',
    type: 'Grant',
    action: 'Research plan credit allocation',
    project: 'Account wallet',
    amount: 2000,
    status: 'Granted',
    reserved: 0,
    released: 0,
  },
];

export function formatVnd(amount: number) {
  return `${new Intl.NumberFormat('en-US').format(amount)} VND`;
}
