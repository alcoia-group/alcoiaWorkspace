import { Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './components/AppLayout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import SignInPage from './pages/SignInPage.jsx';
import VerifyPage from './pages/VerifyPage.jsx';
import AssignmentsPage from './pages/AssignmentsPage.jsx';
import ResultsPage from './pages/ResultsPage.jsx';
import HomePage from './pages/HomePage.jsx';
import ReaderGate from './components/ReaderGate.jsx';
import InvitePage from './pages/InvitePage.jsx';
import LtiJoinPage from './pages/LtiJoinPage.jsx';
import SubjectsPage from './pages/SubjectsPage.jsx';
import AnalyticsPage from './pages/AnalyticsPage.jsx';
// EXAM MODE OFF FOR LAUNCH (AI cost). The page, lib/exam.js and the server routes are all still there; to add it back, restore
// the import, the route below and the nav link in components/AppLayout.jsx, and set FEATURE_EXAM_MODE=on on the server.
// import ExamPage from './pages/ExamPage.jsx';
import FilesPage from './pages/FilesPage.jsx';
import PersonalFilePage from './pages/PersonalFilePage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<Navigate to="/home" replace />} />
        <Route path="/sign-in" element={<SignInPage />} />
        <Route path="/auth-verify" element={<VerifyPage />} />
        <Route path="/invite/accept" element={<InvitePage />} />
        <Route path="/lti/join" element={<LtiJoinPage />} />
        {/* /a/<uuid> is the shape the product plan names for the reader. It
            handles its own auth: an extension handoff code signs the student
            in directly, otherwise it falls back to the sign-in page. */}
        <Route path="/a/:assignmentId" element={<ReaderGate />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/home" element={<HomePage />} />
          <Route path="/assignments" element={<AssignmentsPage />} />
          <Route path="/results" element={<ResultsPage />} />
          <Route path="/results/:assignmentId" element={<ResultsPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/analytics/subjects" element={<SubjectsPage />} />
          <Route path="/files" element={<FilesPage />} />
          <Route path="/f/:id" element={<PersonalFilePage />} />
          {/* EXAM MODE OFF FOR LAUNCH: <Route path="/exam" element={<ExamPage />} /> */}
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
