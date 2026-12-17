import { lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import AppShell from '@/components/layout/AppShell';
import { RequireAuth, RequirePermission } from './ProtectedRoute';
import { QuickActionsProvider } from '@/context/QuickActionsContext';
import PwaPrompt from './PwaPrompt';
import NotFoundPage from './NotFoundPage';
import LoginPage from '@/features/auth/LoginPage';
import SignupPage from '@/features/auth/SignupPage';

// Route-level code splitting keeps the first load small on mobile data.
const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage'));
const WorkRecordsPage = lazy(() => import('@/features/work/WorkRecordsPage'));
const CrewEntryPage = lazy(() => import('@/features/work/CrewEntryPage'));
const EmployeesPage = lazy(() => import('@/features/employees/EmployeesPage'));
const EmployeeProfilePage = lazy(() => import('@/features/employees/EmployeeProfilePage'));
const ProjectsPage = lazy(() => import('@/features/projects/ProjectsPage'));
const ProjectDetailPage = lazy(() => import('@/features/projects/ProjectDetailPage'));
const PaymentsPage = lazy(() => import('@/features/payments/PaymentsPage'));
const ReportsPage = lazy(() => import('@/features/reports/ReportsPage'));
const AuditLogPage = lazy(() => import('@/features/audit/AuditLogPage'));
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'));

const guard = (permission, el) => <RequirePermission permission={permission}>{el}</RequirePermission>;

export default function App() {
  return (
    <BrowserRouter>
      <PwaPrompt />
      <QuickActionsProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route element={<RequireAuth />}>
            <Route element={<AppShell />}>
              <Route index element={guard('dashboard:read', <DashboardPage />)} />
              <Route path="work" element={guard('work:read', <WorkRecordsPage />)} />
              <Route path="work/crew" element={guard('work:write', <CrewEntryPage />)} />
              <Route path="employees" element={guard('employees:read', <EmployeesPage />)} />
              <Route path="employees/:id" element={guard('employees:read', <EmployeeProfilePage />)} />
              <Route path="projects" element={guard('projects:read', <ProjectsPage />)} />
              <Route path="projects/:id" element={guard('projects:read', <ProjectDetailPage />)} />
              <Route path="payments" element={guard('payments:read', <PaymentsPage />)} />
              <Route path="reports" element={guard('reports:read', <ReportsPage />)} />
              <Route path="audit" element={guard('audit:read', <AuditLogPage />)} />
              <Route path="settings" element={guard('settings:read', <SettingsPage />)} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Route>
        </Routes>
      </QuickActionsProvider>
    </BrowserRouter>
  );
}
