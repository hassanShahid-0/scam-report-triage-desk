import { Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './components/AppLayout';
import ProtectedRoute from './components/ProtectedRoute';
import RoleRoute from './components/RoleRoute';
import AuditLogPage from './pages/AuditLogPage';
import CaseDetailsPage from './pages/CaseDetailsPage';
import CasesListPage from './pages/CasesListPage';
import DashboardPage from './pages/DashboardPage';
import LoginPage from './pages/LoginPage';
import NotFoundPage from './pages/NotFoundPage';
import ProfilePage from './pages/ProfilePage';
import RegisterPage from './pages/RegisterPage';
import ReportDetailsPage from './pages/ReportDetailsPage';
import ReportFormPage from './pages/ReportFormPage';
import ReportsListPage from './pages/ReportsListPage';
import ScamTypesPage from './pages/ScamTypesPage';

/** 12 application routes + 404 (Section 9.1). */
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/reports" element={<ReportsListPage />} />
          <Route path="/reports/:id" element={<ReportDetailsPage />} />
          <Route path="/profile" element={<ProfilePage />} />

          <Route element={<RoleRoute roles={['REPORTER']} />}>
            <Route path="/reports/new" element={<ReportFormPage />} />
            <Route path="/reports/:id/edit" element={<ReportFormPage />} />
          </Route>

          <Route element={<RoleRoute roles={['OFFICER']} />}>
            <Route path="/cases" element={<CasesListPage />} />
            <Route path="/cases/:id" element={<CaseDetailsPage />} />
            <Route path="/scam-types" element={<ScamTypesPage />} />
            <Route path="/audit-log" element={<AuditLogPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
