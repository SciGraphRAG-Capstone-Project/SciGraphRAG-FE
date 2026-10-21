import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Skeleton } from 'antd';
import { AppLayout } from '../layouts/AppLayout';
import {
  ResearchWorkspace as Workspace,
  GraphExplorer as Graph,
  SavedResearch as Saved,
} from '@/features/graph';

const Library = lazy(() => import('@/features/paper').then((m) => ({ default: m.PaperLibrary })));
const Queue = lazy(() => import('@/features/curation').then((m) => ({ default: m.ReviewQueue })));
const Review = lazy(() => import('@/features/curation').then((m) => ({ default: m.ReviewDetail })));
const Users = lazy(() => import('@/features/admin').then((m) => ({ default: m.UserManagement })));
const Monitor = lazy(() => import('@/features/admin').then((m) => ({ default: m.SystemMonitor })));
const Settings = lazy(() => import('@/features/admin').then((m) => ({ default: m.Settings })));
const NotFound = lazy(() => import('@/pages/NotFound'));

export function AppRouter() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Navigate to="/workspace" replace />} />
        <Route
          path="workspace"
          element={
            <Suspense fallback={<LoadingScreen />}>
              <Workspace />
            </Suspense>
          }
        />
        <Route
          path="papers"
          element={
            <Suspense fallback={<LoadingScreen />}>
              <Library />
            </Suspense>
          }
        />
        <Route
          path="graph"
          element={
            <Suspense fallback={<LoadingScreen />}>
              <Graph />
            </Suspense>
          }
        />
        <Route
          path="saved"
          element={
            <Suspense fallback={<LoadingScreen />}>
              <Saved />
            </Suspense>
          }
        />
        <Route
          path="curation"
          element={
            <Suspense fallback={<LoadingScreen />}>
              <Queue />
            </Suspense>
          }
        />
        <Route
          path="curation/review/:id"
          element={
            <Suspense fallback={<LoadingScreen />}>
              <Review />
            </Suspense>
          }
        />
        <Route
          path="admin/users"
          element={
            <Suspense fallback={<LoadingScreen />}>
              <Users />
            </Suspense>
          }
        />
        <Route
          path="admin/monitor"
          element={
            <Suspense fallback={<LoadingScreen />}>
              <Monitor />
            </Suspense>
          }
        />
        <Route
          path="admin/settings"
          element={
            <Suspense fallback={<LoadingScreen />}>
              <Settings />
            </Suspense>
          }
        />
        <Route
          path="*"
          element={
            <Suspense fallback={<LoadingScreen />}>
              <NotFound />
            </Suspense>
          }
        />
      </Route>
    </Routes>
  );
}

function LoadingScreen() {
  return (
    <div className="surface route-loading" role="status" aria-label="Loading screen">
      <Skeleton active paragraph={{ rows: 7 }} />
    </div>
  );
}
