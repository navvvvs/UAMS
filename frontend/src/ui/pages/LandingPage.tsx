import { Link } from "react-router-dom";

export function LandingPage() {
  return (
    <div className="hero">
      <div className="heroInner">
        <div className="heroLeft">
          <div className="badge">University Attendance Management System</div>
          <h1>Secure, role-based attendance tracking for Admins, Teachers, and Students.</h1>
          <p className="muted">
            Manage batches, import rosters, run live sessions, and track attendance with audit logging and strict access
            control.
          </p>
          <div className="heroActions">
            <Link className="button" to="/login">
              Login
            </Link>
            <Link className="button secondary" to="/signup">
              Sign up
            </Link>
          </div>
        </div>

        <div className="heroRight card cardSurface">
          <div className="grid2">
            <div className="feature">
              <div className="featureTitle">JWT + refresh rotation</div>
              <div className="subtle">Short-lived access tokens with secure refresh handling.</div>
            </div>
            <div className="feature">
              <div className="featureTitle">Strict RBAC</div>
              <div className="subtle">Ownership checks and role-scoped navigation.</div>
            </div>
            <div className="feature">
              <div className="featureTitle">Excel roster import</div>
              <div className="subtle">Upload student rosters quickly (with validation).</div>
            </div>
            <div className="feature">
              <div className="featureTitle">Live session monitor</div>
              <div className="subtle">Real-time attendance count during active sessions.</div>
            </div>
          </div>
          <div className="subtle" style={{ marginTop: 12 }}>
            Demo logins are available on the Login page.
          </div>
        </div>
      </div>
    </div>
  );
}

