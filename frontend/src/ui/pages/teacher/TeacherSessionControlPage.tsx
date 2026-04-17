import React from "react";
import { Link } from "react-router-dom";
import { api } from "../../utils/api";

type Batch = { id: string; batchName: string };
type Session = { id: string; batchId: string; sessionDate: string; status: "DRAFT" | "ACTIVE" | "CLOSED" };

export function TeacherSessionControlPage() {
  const [batches, setBatches] = React.useState<Batch[]>([]);
  const [sessions, setSessions] = React.useState<Session[]>([]);
  const [batchId, setBatchId] = React.useState<string>("");
  const [sessionDate, setSessionDate] = React.useState<string>(() => new Date().toISOString().slice(0, 10));
  const [error, setError] = React.useState<string | null>(null);

  async function load() {
    const b = await api.request<{ items: Batch[] }>("/api/v1/teacher/batches", { method: "GET" });
    setBatches(b.items);
    const s = await api.request<{ items: Session[] }>("/api/v1/teacher/sessions", { method: "GET" });
    setSessions(s.items);
    if (!batchId && b.items[0]) setBatchId(b.items[0].id);
  }

  React.useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createSession() {
    setError(null);
    try {
      await api.request("/api/v1/teacher/sessions", {
        method: "POST",
        body: JSON.stringify({ batchId, sessionDate })
      });
      await load();
    } catch (e: any) {
      setError(e?.message || "Failed");
    }
  }

  async function start(sessionId: string) {
    await api.request(`/api/v1/teacher/sessions/${sessionId}/start`, { method: "POST", body: JSON.stringify({}) });
    await load();
  }

  async function stop(sessionId: string) {
    await api.request(`/api/v1/teacher/sessions/${sessionId}/stop`, { method: "POST", body: JSON.stringify({}) });
    await load();
  }

  return (
    <div>
      <h2>Sessions</h2>
      <div className="card">
        <div className="row">
          <select value={batchId} onChange={(e) => setBatchId(e.target.value)}>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.batchName}
              </option>
            ))}
          </select>
          <input type="date" value={sessionDate} onChange={(e) => setSessionDate(e.target.value)} />
          <button disabled={!batchId} onClick={createSession}>
            Create session
          </button>
        </div>
        {error && <p style={{ color: "#8a0000" }}>{error}</p>}
      </div>

      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {sessions.map((s) => (
            <tr key={s.id}>
              <td>{s.sessionDate}</td>
              <td>{s.status}</td>
              <td className="row">
                <Link to={`/teacher/sessions/${s.id}/live`}>Live</Link>
                <Link to={`/teacher/sessions/${s.id}/proxy`}>Edit</Link>
                <button disabled={s.status !== "DRAFT"} onClick={() => start(s.id)}>
                  Start
                </button>
                <button disabled={s.status !== "ACTIVE"} onClick={() => stop(s.id)}>
                  Stop
                </button>
              </td>
            </tr>
          ))}
          {sessions.length === 0 && (
            <tr>
              <td colSpan={3} className="muted">
                No sessions yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

