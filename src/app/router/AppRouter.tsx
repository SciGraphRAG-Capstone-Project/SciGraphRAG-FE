import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '../layouts/AppLayout';
import { AuthLayout } from '../layouts/AuthLayout';
import {
  ResearchWorkspace as Workspace,
  GraphExplorer as Graph,
  SavedResearch as Saved,
  Communities,
  Discovery,
  GraphExports as Exports,
} from '@/features/graph';

const Library = lazy(() => import('@/features/paper').then((m) => ({ default: m.PaperLibrary })));
const Queue = lazy(() => import('@/features/curation').then((m) => ({ default: m.ReviewQueue })));
const Review = lazy(() => import('@/features/curation').then((m) => ({ default: m.ReviewDetail })));
const Users = lazy(() => import('@/features/admin').then((m) => ({ default: m.UserManagement })));
const Monitor = lazy(() => import('@/features/admin').then((m) => ({ default: m.SystemMonitor })));
const Settings = lazy(() => import('@/features/admin').then((m) => ({ default: m.Settings })));
const NotFound = lazy(() => import('@/pages/NotFound'));
const AccessDenied = lazy(() => import('@/pages/AccessDenied'));
const Login = lazy(() => import('@/features/auth').then((m) => ({ default: m.Login })));
const Register = lazy(() => import('@/features/auth').then((m) => ({ default: m.Register })));
const VerifyEmail = lazy(() => import('@/features/auth').then((m) => ({ default: m.VerifyEmail })));
const Profile = lazy(() => import('@/features/profile').then((m) => ({ default: m.Profile })));
const Projects = lazy(() => import('@/features/project').then((m) => ({ default: m.ProjectList })));
const Project = lazy(() =>
  import('@/features/project').then((m) => ({ default: m.ProjectDetail })),
);
const Members = lazy(() =>
  import('@/features/project').then((m) => ({ default: m.ProjectMembers })),
);
const Invitations = lazy(() =>
  import('@/features/project').then((m) => ({ default: m.Invitations })),
);
const Corpora = lazy(() => import('@/features/corpus').then((m) => ({ default: m.Corpora })));
const PaperDetail = lazy(() =>
  import('@/features/paper').then((m) => ({ default: m.PaperDetail })),
);
const Plans = lazy(() => import('@/features/billing').then((m) => ({ default: m.Plans })));
const Checkout = lazy(() => import('@/features/billing').then((m) => ({ default: m.Checkout })));
const Subscription = lazy(() =>
  import('@/features/billing').then((m) => ({ default: m.Subscription })),
);
const Credits = lazy(() => import('@/features/billing').then((m) => ({ default: m.Credits })));
const Payments = lazy(() => import('@/features/billing').then((m) => ({ default: m.Payments })));
const Builds = lazy(() => import('@/features/job').then((m) => ({ default: m.GraphBuilds })));
const BuildDetail = lazy(() => import('@/features/job').then((m) => ({ default: m.BuildDetail })));
const Jobs = lazy(() => import('@/features/job').then((m) => ({ default: m.ProjectJobs })));
const CreateReview = lazy(() =>
  import('@/features/curation').then((m) => ({ default: m.CreateReview })),
);
const AdminPlans = lazy(() => import('@/features/admin').then((m) => ({ default: m.AdminPlans })));
const AdminSubscriptions = lazy(() =>
  import('@/features/admin').then((m) => ({ default: m.AdminSubscriptions })),
);
const AdminPayments = lazy(() =>
  import('@/features/admin').then((m) => ({ default: m.AdminPayments })),
);
const AdminCredits = lazy(() =>
  import('@/features/admin').then((m) => ({ default: m.AdminCredits })),
);
const Reconciliation = lazy(() =>
  import('@/features/admin').then((m) => ({ default: m.Reconciliation })),
);

export function AppRouter() {
  return (
    <Routes>
      <Route element={<AuthLayout />}>
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="verify-email" element={<VerifyEmail />} />
      </Route>
      <Route element={<AppLayout />}>
        <Route index element={<Navigate to="/workspace" replace />} />
        <Route path="workspace" element={<Workspace />} />
        <Route path="papers" element={<Library />} />
        <Route path="papers/:paperId" element={<PaperDetail />} />
        <Route path="projects" element={<Projects />} />
        <Route path="projects/:projectId" element={<Project />} />
        <Route path="projects/:projectId/members" element={<Members />} />
        <Route path="invitations" element={<Invitations />} />
        <Route path="corpora" element={<Corpora />} />
        <Route path="builds" element={<Builds />} />
        <Route path="builds/:buildId" element={<BuildDetail />} />
        <Route path="jobs" element={<Jobs />} />
        <Route path="graph" element={<Graph />} />
        <Route path="saved" element={<Saved />} />
        <Route path="communities" element={<Communities />} />
        <Route path="discovery" element={<Discovery />} />
        <Route path="exports" element={<Exports />} />
        <Route path="reviews/new" element={<CreateReview />} />
        <Route path="profile" element={<Profile />} />
        <Route path="billing/plans" element={<Plans />} />
        <Route path="billing/checkout" element={<Checkout />} />
        <Route path="billing/subscription" element={<Subscription />} />
        <Route path="billing/credits" element={<Credits />} />
        <Route path="billing/payments" element={<Payments />} />
        <Route path="curation" element={<Queue />} />
        <Route path="curation/review/:id" element={<Review />} />
        <Route path="admin/users" element={<Users />} />
        <Route path="admin/monitor" element={<Monitor />} />
        <Route path="admin/settings" element={<Settings />} />
        <Route path="admin/plans" element={<AdminPlans />} />
        <Route path="admin/subscriptions" element={<AdminSubscriptions />} />
        <Route path="admin/payments" element={<AdminPayments />} />
        <Route path="admin/credits" element={<AdminCredits />} />
        <Route path="admin/reconciliation" element={<Reconciliation />} />
        <Route path="access-denied" element={<AccessDenied />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
