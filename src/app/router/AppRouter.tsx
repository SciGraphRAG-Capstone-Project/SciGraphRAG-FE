import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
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
        <Route path="workspace" element={<Workspace />} />
        <Route path="papers" element={<Library />} />
        <Route path="graph" element={<Graph />} />
        <Route path="saved" element={<Saved />} />
        <Route path="curation" element={<Queue />} />
        <Route path="curation/review/:id" element={<Review />} />
        <Route path="admin/users" element={<Users />} />
        <Route path="admin/monitor" element={<Monitor />} />
        <Route path="admin/settings" element={<Settings />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
