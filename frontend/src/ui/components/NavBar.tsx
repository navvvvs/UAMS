import { Link } from "react-router-dom";
import { useAuth } from "../state/auth";
import { api } from "../utils/api";

export function NavBar() {
  const { user, clear } = useAuth();

  async function logout() {
    try {
      await api.request("/api/v1/auth/logout", { method: "POST", body: JSON.stringify({}) });
    } catch {
      // ignore
    } finally {
      clear();
      window.location.href = "/login";
    }
  }

  const title = "UAMS";

  return (
    <div className="appBar">
      <Link className="brand" to="/">
        {title}
      </Link>
      <div className="appBarRight">
        {!user && (
          <div className="navLinks">
            <Link className="navLink" to="/login">
              Login
            </Link>
            <Link className="button small secondary" to="/signup">
              Sign up
            </Link>
          </div>
        )}
        {user?.role !== "STUDENT" && user && (
          <div className="navLinks">
            {user.role === "TEACHER" && (
              <>
                <Link className="navLink" to="/teacher/batches">
                  Batches
                </Link>
                <Link className="navLink" to="/teacher/sessions">
                  Sessions
                </Link>
              </>
            )}
            {user.role === "ADMIN" && (
              <>
                <Link className="navLink" to="/admin/users">
                  Users
                </Link>
                <Link className="navLink" to="/admin/audit">
                  Audit
                </Link>
              </>
            )}
          </div>
        )}
        {user && (
          <button className="button small secondary" aria-label="Logout" onClick={logout} title="Logout">
            Logout
          </button>
        )}
      </div>
    </div>
  );
}

