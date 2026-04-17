import { Navigate, Route, Routes } from "react-router-dom";
import { LandingPage } from "./pages/LandingPage";
import { LoginPage } from "./pages/LoginPage";
import { SignupPage } from "./pages/SignupPage";
import { TeacherBatchesPage } from "./pages/teacher/TeacherBatchesPage";
import { TeacherRosterUploadPage } from "./pages/teacher/TeacherRosterUploadPage";
import { TeacherSessionControlPage } from "./pages/teacher/TeacherSessionControlPage";
import { TeacherLiveMonitorPage } from "./pages/teacher/TeacherLiveMonitorPage";
import { TeacherProxyEditorPage } from "./pages/teacher/TeacherProxyEditorPage";
import { StudentDashboardPage } from "./pages/student/StudentDashboardPage";
import { AdminUsersPage } from "./pages/admin/AdminUsersPage";
import { AdminAuditPage } from "./pages/admin/AdminAuditPage";
import { NavBar } from "./components/NavBar";
import { useAuth } from "./state/auth";

export function App() {
  const { user } = useAuth();

  return (
    <div className="appShell">
      <NavBar />
      <div className="container">
      <Routes>
        <Route path="/" element={user ? <Navigate to={defaultPathForRole(user.role)} replace /> : <LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />

        <Route path="/teacher/batches" element={<RequireRole role="TEACHER"><TeacherBatchesPage /></RequireRole>} />
        <Route path="/teacher/batches/:batchId/upload" element={<RequireRole role="TEACHER"><TeacherRosterUploadPage /></RequireRole>} />
        <Route path="/teacher/sessions" element={<RequireRole role="TEACHER"><TeacherSessionControlPage /></RequireRole>} />
        <Route path="/teacher/sessions/:sessionId/live" element={<RequireRole role="TEACHER"><TeacherLiveMonitorPage /></RequireRole>} />
        <Route path="/teacher/sessions/:sessionId/proxy" element={<RequireRole role="TEACHER"><TeacherProxyEditorPage /></RequireRole>} />

        <Route path="/student" element={<RequireRole role="STUDENT"><StudentDashboardPage /></RequireRole>} />

        <Route path="/admin/users" element={<RequireRole role="ADMIN"><AdminUsersPage /></RequireRole>} />
        <Route path="/admin/audit" element={<RequireRole role="ADMIN"><AdminAuditPage /></RequireRole>} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </div>
    </div>
  );
}

function defaultPathForRole(role: "ADMIN" | "TEACHER" | "STUDENT") {
  if (role === "ADMIN") return "/admin/users";
  if (role === "TEACHER") return "/teacher/batches";
  return "/student";
}

function RequireRole(props: { role: "ADMIN" | "TEACHER" | "STUDENT"; children: React.ReactNode }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== props.role) return <Navigate to="/" replace />;
  return <>{props.children}</>;
}

