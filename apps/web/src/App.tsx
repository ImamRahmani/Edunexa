import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute, RoleRoute } from '@/components/shared/route-guards';
import { AuthProvider } from '@/contexts/auth-context';
import { DashboardPage } from '@/pages/dashboard-page';
import { LoginPage } from '@/pages/login-page';
import { StudentsPage } from '@/pages/students-page';
import { TentorsPage } from '@/pages/tentors-page';

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/users/students"
            element={
              <RoleRoute allowedRoles={['ADMIN']}>
                <StudentsPage />
              </RoleRoute>
            }
          />
          <Route
            path="/users/tentors"
            element={
              <RoleRoute allowedRoles={['ADMIN']}>
                <TentorsPage />
              </RoleRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
