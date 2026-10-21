export type AccountRole = 'RESEARCHER' | 'ADMIN';
export type AccountStatus = 'ACTIVE' | 'PENDING_VERIFICATION' | 'SUSPENDED' | 'DISABLED';
export interface DemoUser {
  id: string;
  name: string;
  email: string;
  role: AccountRole;
  status: AccountStatus;
  joined: string;
}
export const roleLabels: Record<AccountRole, string> = {
  RESEARCHER: 'Researcher',
  ADMIN: 'Administrator',
};
export const roleOptions = [
  { value: 'RESEARCHER', label: roleLabels.RESEARCHER },
  { value: 'ADMIN', label: roleLabels.ADMIN },
];
export const accountStatusOptions = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'PENDING_VERIFICATION', label: 'Pending verification' },
  { value: 'SUSPENDED', label: 'Suspended' },
  { value: 'DISABLED', label: 'Disabled' },
];
export const demoUsers: DemoUser[] = [
  {
    id: 'u1',
    name: 'Mira Chen',
    email: 'mira.chen@example.com',
    role: 'RESEARCHER',
    status: 'ACTIVE',
    joined: '12 Oct 2026',
  },
  {
    id: 'u2',
    name: 'Alex Lee',
    email: 'alex.lee@example.com',
    role: 'ADMIN',
    status: 'ACTIVE',
    joined: '08 Oct 2026',
  },
  {
    id: 'u3',
    name: 'Jonas Weber',
    email: 'jonas.weber@example.com',
    role: 'RESEARCHER',
    status: 'SUSPENDED',
    joined: '15 Oct 2026',
  },
  {
    id: 'u4',
    name: 'Amara Okafor',
    email: 'amara.okafor@example.com',
    role: 'RESEARCHER',
    status: 'PENDING_VERIFICATION',
    joined: '20 Oct 2026',
  },
  {
    id: 'u5',
    name: 'Nina Park',
    email: 'nina.park@example.com',
    role: 'RESEARCHER',
    status: 'DISABLED',
    joined: '10 Oct 2026',
  },
];
export interface DemoJob {
  id: string;
  title: string;
  project: string;
  status: 'RUNNING' | 'QUEUED' | 'SUCCEEDED' | 'FAILED';
  progress: number;
  stage: string;
  submitted: string;
  error?: string;
}
export const demoJobs: DemoJob[] = [
  {
    id: 'JOB-1042',
    title: 'Prepare literature collection',
    project: 'Connected literature',
    status: 'RUNNING',
    progress: 64,
    stage: 'Preparing passages · 16 of 25 papers',
    submitted: '21 Oct 2026, 09:12 UTC',
  },
  {
    id: 'JOB-1041',
    title: 'Build evidence graph',
    project: 'Connected literature',
    status: 'QUEUED',
    progress: 0,
    stage: 'Waiting for a processing slot',
    submitted: '21 Oct 2026, 09:10 UTC',
  },
  {
    id: 'JOB-1040',
    title: 'Prepare survey paper',
    project: 'Scientific discovery',
    status: 'FAILED',
    progress: 32,
    stage: 'Document preparation stopped',
    submitted: '21 Oct 2026, 09:02 UTC',
    error:
      'No readable text was found in the sample PDF. Inspect the document and provide a readable replacement before another processing request.',
  },
  {
    id: 'JOB-1039',
    title: 'Export selected graph',
    project: 'Connected literature',
    status: 'SUCCEEDED',
    progress: 100,
    stage: 'Example export completed',
    submitted: '21 Oct 2026, 08:48 UTC',
  },
];
export const statusLabels = {
  ACTIVE: 'Active',
  PENDING_VERIFICATION: 'Pending verification',
  SUSPENDED: 'Suspended',
  DISABLED: 'Disabled',
  RUNNING: 'Running',
  QUEUED: 'Queued',
  SUCCEEDED: 'Completed',
  FAILED: 'Failed',
};
export const statusColors = {
  ACTIVE: 'green',
  PENDING_VERIFICATION: 'gold',
  SUSPENDED: 'orange',
  DISABLED: 'default',
  RUNNING: 'blue',
  QUEUED: 'default',
  SUCCEEDED: 'green',
  FAILED: 'red',
};
