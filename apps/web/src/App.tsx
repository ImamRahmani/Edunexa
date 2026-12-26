import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute, RoleRoute } from '@/components/shared/route-guards';
import { AuthProvider } from '@/contexts/auth-context';
import { DashboardPage } from '@/pages/dashboard-page';
import { LiveClassesPage } from '@/pages/live-classes-page';
import { LoginPage } from '@/pages/login-page';
import { MaterialsPage } from '@/pages/materials-page';
import { ProgramsSubjectsPage } from '@/pages/programs-subjects-page';
import { QuestionEditorPage } from '@/pages/question-editor-page';
import { QuestionsPage } from '@/pages/questions-page';
import { QuizPackageEditorPage } from '@/pages/quiz-package-editor-page';
import { QuizPackagesPage } from '@/pages/quiz-packages-page';
import { StudentsPage } from '@/pages/students-page';
import { TentorsPage } from '@/pages/tentors-page';
import { TopicsPage } from '@/pages/topics-page';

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
            path="/catalog/programs"
            element={
              <RoleRoute allowedRoles={['ADMIN']}>
                <ProgramsSubjectsPage />
              </RoleRoute>
            }
          />
          <Route
            path="/catalog/topics"
            element={
              <ProtectedRoute>
                <TopicsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/catalog/materials"
            element={
              <ProtectedRoute>
                <MaterialsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/questions"
            element={
              <ProtectedRoute>
                <QuestionsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/questions/new"
            element={
              <ProtectedRoute>
                <QuestionEditorPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/questions/:id/edit"
            element={
              <ProtectedRoute>
                <QuestionEditorPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/quiz-packages"
            element={
              <ProtectedRoute>
                <QuizPackagesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/quiz-packages/new"
            element={
              <ProtectedRoute>
                <QuizPackageEditorPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/quiz-packages/:id/edit"
            element={
              <ProtectedRoute>
                <QuizPackageEditorPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/live-classes"
            element={
              <ProtectedRoute>
                <LiveClassesPage />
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
