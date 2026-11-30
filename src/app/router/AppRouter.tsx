import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '../layouts/AppLayout';
import { AuthLayout } from '../layouts/AuthLayout';
import { RequireAdmin, RequireAuth, ProjectAccess } from './Access';
import { ProjectBoundary } from '@/features/project';
import { Unavailable } from '@/shared/components/RemoteState';
const Login = lazy(() => import('@/features/auth').then((m) => ({ default: m.Login })));
const Register = lazy(() => import('@/features/auth').then((m) => ({ default: m.Register })));
const VerifyEmail = lazy(() => import('@/features/auth').then((m) => ({ default: m.VerifyEmail })));
const ForgotPassword = lazy(() =>
  import('@/features/auth').then((m) => ({ default: m.ForgotPassword })),
);
const Projects = lazy(() => import('@/features/project').then((m) => ({ default: m.ProjectList })));
const ProjectTrash = lazy(() =>
  import('@/features/project').then((m) => ({ default: m.ProjectTrash })),
);
const Project = lazy(() =>
  import('@/features/project').then((m) => ({ default: m.ProjectDetail })),
);
const Members = lazy(() =>
  import('@/features/project').then((m) => ({ default: m.ProjectMembers })),
);
const Invitations = lazy(() =>
  import('@/features/project').then((m) => ({ default: m.Invitations })),
);
const Library = lazy(() => import('@/features/paper').then((m) => ({ default: m.PaperLibrary })));
const PaperDetail = lazy(() =>
  import('@/features/paper').then((m) => ({ default: m.PaperDetail })),
);
const Builds = lazy(() => import('@/features/job').then((m) => ({ default: m.GraphBuilds })));
const BuildDetail = lazy(() => import('@/features/job').then((m) => ({ default: m.BuildDetail })));
const Jobs = lazy(() => import('@/features/job').then((m) => ({ default: m.ProjectJobs })));
const Monitor = lazy(() => import('@/features/job').then((m) => ({ default: m.JobList })));
const Graph = lazy(() => import('@/features/graph').then((m) => ({ default: m.GraphExplorer })));
const Workspace = lazy(() =>
  import('@/features/graph').then((m) => ({ default: m.ResearchWorkspace })),
);
const Discovery = lazy(() => import('@/features/graph').then((m) => ({ default: m.Discovery })));
const Curation = lazy(() =>
  import('@/features/curation').then((m) => ({ default: m.CurationWorkspace })),
);
const Findings = lazy(() =>
  import('@/features/findings').then((m) => ({ default: m.FindingList })),
);
const Finding = lazy(() =>
  import('@/features/findings').then((m) => ({ default: m.FindingDetail })),
);
const Profile = lazy(() => import('@/features/profile').then((m) => ({ default: m.Profile })));
const Users = lazy(() => import('@/features/admin').then((m) => ({ default: m.UserManagement })));
const Domains = lazy(() => import('@/features/admin').then((m) => ({ default: m.DomainCatalog })));
const Ontology = lazy(() =>
  import('@/features/admin').then((m) => ({ default: m.DomainOntology })),
);
const Audit = lazy(() => import('@/features/admin').then((m) => ({ default: m.AuditLog })));
const NotFound = lazy(() => import('@/pages/NotFound'));
function PendingExport() {
  return (
    <Unavailable
      title="This feature is not available yet"
      detail="Its remaining product rules must be approved before it can be used."
    />
  );
}
export function AppRouter() {
  return (
    <Routes>
      <Route element={<AuthLayout />}>
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="verify-email" element={<VerifyEmail />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
      </Route>
      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to="/projects" replace />} />
        <Route path="projects" element={<Projects />} />
        <Route path="trash" element={<ProjectTrash />} />
        <Route path="projects/:projectId" element={<ProjectBoundary />}>
          <Route index element={<Project />} />
          <Route path="members" element={<Members />} />
          <Route
            path="papers"
            element={
              <ProjectAccess permission="PROJECT_VIEW">
                <Library />
              </ProjectAccess>
            }
          />
          <Route
            path="papers/:paperId"
            element={
              <ProjectAccess permission="PROJECT_VIEW">
                <PaperDetail />
              </ProjectAccess>
            }
          />
          <Route
            path="builds"
            element={
              <ProjectAccess permission="PROJECT_VIEW">
                <Builds />
              </ProjectAccess>
            }
          />
          <Route
            path="builds/:buildId"
            element={
              <ProjectAccess permission="PROJECT_VIEW">
                <BuildDetail />
              </ProjectAccess>
            }
          />
          <Route
            path="jobs"
            element={
              <ProjectAccess permission="PROJECT_VIEW">
                <Jobs />
              </ProjectAccess>
            }
          />
          <Route
            path="graph"
            element={
              <ProjectAccess permission="GRAPH_VIEW">
                <Graph />
              </ProjectAccess>
            }
          />
          <Route
            path="workspace"
            element={
              <ProjectAccess permission="GRAPH_QA" write>
                <Workspace />
              </ProjectAccess>
            }
          />
          <Route
            path="discovery"
            element={
              <ProjectAccess permission="GRAPH_HIDDEN_PATH_DISCOVER" write>
                <Discovery />
              </ProjectAccess>
            }
          />
          <Route
            path="curation"
            element={
              <ProjectAccess permission="GRAPH_REVIEW">
                <Curation />
              </ProjectAccess>
            }
          />
          <Route
            path="findings"
            element={
              <ProjectAccess permission="FINDING_VIEW">
                <Findings />
              </ProjectAccess>
            }
          />
          <Route
            path="findings/:findingId"
            element={
              <ProjectAccess permission="FINDING_VIEW">
                <Finding />
              </ProjectAccess>
            }
          />
          <Route path="exports" element={<PendingExport />} />
        </Route>
        <Route path="profile" element={<Profile />} />
        <Route path="invitations" element={<Invitations />} />
        <Route path="project-invitations/:invitationToken" element={<Invitations />} />
        <Route
          path="admin/users"
          element={
            <RequireAdmin>
              <Users />
            </RequireAdmin>
          }
        />
        <Route
          path="admin/domains"
          element={
            <RequireAdmin>
              <Domains />
            </RequireAdmin>
          }
        />
        <Route
          path="admin/domains/:domainId/ontology"
          element={
            <RequireAdmin>
              <Ontology />
            </RequireAdmin>
          }
        />
        <Route
          path="admin/audit"
          element={
            <RequireAdmin>
              <Audit />
            </RequireAdmin>
          }
        />
        <Route
          path="admin/monitor"
          element={
            <RequireAdmin>
              <Monitor />
            </RequireAdmin>
          }
        />
        {['workspace', 'papers', 'graph', 'saved', 'builds', 'jobs', 'curation', 'discovery'].map(
          (path) => (
            <Route key={path} path={path} element={<Navigate to="/projects" replace />} />
          ),
        )}
        <Route path="exports" element={<PendingExport />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
