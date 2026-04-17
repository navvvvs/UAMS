import React from "react";
import { api } from "../../utils/api";
import { useAuth } from "../../state/auth";

type ActiveSession = { sessionId: string; sessionDate: string; batchName: string; status: "ACTIVE" | "CLOSED" | "DRAFT" };
type MeAttendance = {
  totals: { present: number; total: number; percentage: number };
  history: { sessionId: string; sessionDate: string; batchName: string; status: "PRESENT" | "ABSENT" | "FLAGGED_PROXY"; proxyFlag: boolean }[];
  activeSessions: ActiveSession[];
};

export function StudentDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = React.useState<MeAttendance | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = React.useState(false);

  async function load() {
    setError(null);
    const res = await api.request<MeAttendance>("/api/v1/student/attendance/me", { method: "GET" });
    setData(res);
  }

  React.useEffect(() => {
    void load();
  }, []);

  async function mark(sessionId: string) {
    setBusy(sessionId);
    setError(null);
    try {
      await api.request(`/api/v1/student/sessions/${sessionId}/mark`, { method: "POST", body: JSON.stringify({}) });
      await load();
    } catch (e: any) {
      setError(e?.message || "Failed to mark");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      {error && <p style={{ color: "#8a0000", margin: "8px 0 0" }}>{error}</p>}
      {!data && <p className="muted">Loading...</p>}
      {data && (
        <>
          <div className="card">
            <div className="row">
              <div className="avatar">{(user?.username?.[0] || "U").toUpperCase()}</div>
              <div className="kv">
                <div style={{ fontWeight: 800, fontSize: 16 }}>{user?.username || "Student"}</div>
                <div className="subtle">Attendance overview for your batches</div>
                <label className="subtle" style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  Proxy Flag <input type="checkbox" readOnly checked={data.history.some((h) => h.proxyFlag)} />
                </label>
              </div>
              <div className="spacer" />
            </div>
          </div>

          <div className="sectionTitle">Attendance Progress</div>
          <div className="card">
            <div className="row" style={{ alignItems: "baseline" }}>
              <div style={{ fontWeight: 700 }}>Overall Attendance</div>
              <div className="spacer" />
              <div style={{ fontWeight: 800, color: "var(--primary-2)" }}>
                {data.totals.present} / {data.totals.total} Days
              </div>
            </div>
            <div style={{ marginTop: 10 }} className="progressBar" aria-label="Attendance progress">
              <div className="progressFill" style={{ width: `${Math.min(100, Math.max(0, data.totals.percentage))}%` }} />
            </div>
            <div className="subtle" style={{ marginTop: 8, display: "flex", justifyContent: "space-between" }}>
              <span>Includes old class attendance = {Math.max(0, data.totals.total - data.activeSessions.length)}</span>
              <span>{data.totals.percentage.toFixed(1)}%</span>
            </div>
          </div>

          <details className="card detailsCard" open={detailsOpen} onToggle={(e) => setDetailsOpen((e.target as HTMLDetailsElement).open)}>
            <summary className="detailsSummary">
              <span style={{ fontWeight: 800, color: "var(--primary-2)" }}>▦</span>
              <div>
                <div style={{ fontWeight: 800, color: "var(--primary-2)" }}>View Details</div>
                <div className="subtle">
                  {data.totals.present} of {data.totals.total} classes attended
                </div>
              </div>
              <div className="spacer" />
              <span className="subtle">{detailsOpen ? "▴" : "▾"}</span>
            </summary>
            <div className="detailsBody">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Batch</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.history.map((h) => (
                    <tr key={h.sessionId}>
                      <td>{h.sessionDate}</td>
                      <td>{h.batchName}</td>
                      <td>
                        {h.status}
                        {h.proxyFlag ? " (Proxy flagged)" : ""}
                      </td>
                    </tr>
                  ))}
                  {data.history.length === 0 && (
                    <tr>
                      <td colSpan={3} className="muted">
                        No attendance records yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </details>

          {data.activeSessions.length === 0 ? (
            <div className="pillBanner">🔒 Attendance Disabled</div>
          ) : (
            <>
              <div className="sectionTitle">Active Sessions</div>
              {data.activeSessions.map((s) => (
                <div className="card cardSurface" key={s.sessionId}>
                  <div className="row">
                    <div>
                      <div style={{ fontWeight: 800 }}>{s.batchName}</div>
                      <div className="subtle">{s.sessionDate}</div>
                    </div>
                    <div className="spacer" />
                    <button disabled={busy === s.sessionId} onClick={() => mark(s.sessionId)}>
                      {busy === s.sessionId ? "Marking..." : "Mark attendance"}
                    </button>
                  </div>
                </div>
              ))}
            </>
          )}

          <div style={{ marginTop: 14 }}>
            <div className="panelHeader">
              <span>☑</span>
              <span>Assignment Submissions</span>
            </div>
            <div className="panelBody">
              <div className="muted">No assignments available yet.</div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

