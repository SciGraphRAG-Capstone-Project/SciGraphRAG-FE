import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/features/auth';
import { useProject } from '@/entities/project';
import { can, canResearch, type PermissionCode } from '@/entities/project/types';
import { RemoteState, Unavailable } from '@/shared/components/RemoteState';
export function RequireAuth({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const location = useLocation();
  if (auth.loading) return <RemoteState pending />;
  if (!auth.user) return <Navigate to="/login" state={{ returnTo: location.pathname }} replace />;
  if (auth.user.status !== 'ACTIVE')
    return (
      <Unavailable
        title="Account access unavailable"
        detail="Verify your email or contact your administrator about your account status."
      />
    );
  return <>{children}</>;
}
export function RequireAdmin({ children }: { children: ReactNode }) {
  const auth = useAuth();
  return auth.user?.systemRole === 'ADMIN' ? (
    <>{children}</>
  ) : (
    <Unavailable
      title="Administrator access required"
      detail="This account does not have system administration authority."
    />
  );
}
export function ProjectAccess({
  permission,
  write = false,
  children,
}: {
  permission: PermissionCode;
  write?: boolean;
  children: ReactNode;
}) {
  const project = useProject();
  return (write ? canResearch(project, permission) : can(project, permission)) ? (
    <>{children}</>
  ) : (
    <Unavailable
      title="This research view is unavailable"
      detail="Your current Project permissions or lifecycle state do not permit this operation."
    />
  );
}
