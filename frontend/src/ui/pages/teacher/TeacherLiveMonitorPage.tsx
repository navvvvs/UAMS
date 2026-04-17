import React from "react";
import { useParams } from "react-router-dom";
import { io, Socket } from "socket.io-client";
import { api } from "../../utils/api";

type Live = {
  sessionId: string;
  status: "DRAFT" | "ACTIVE" | "CLOSED";
  presentCount: number;
  marked: { studentId: string; enrollmentNumber: string; name: string; markedAt: string }[];
};

export function TeacherLiveMonitorPage() {
  const { sessionId } = useParams();
  const [live, setLive] = React.useState<Live | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!sessionId) return;
    let socket: Socket | null = null;
    let cancelled = false;

    async function init() {
      setError(null);
      const initial = await api.request<Live>(`/api/v1/teacher/sessions/${sessionId}/live`, { method: "GET" });
      if (!cancelled) setLive(initial);

      socket = io("http://localhost:4000", {
        transports: ["websocket"],
        auth: { token: localStorage.getItem("uams_access") || "" }
      });

      socket.on("connect", () => {
        socket!.emit("teacher:join_session", { sessionId });
      });

      socket.on("session:live_update", (payload: Live) => {
        setLive(payload);
      });

      socket.on("connect_error", (e: any) => setError(e?.message || "Socket error"));
    }

    void init();

    return () => {
      cancelled = true;
      socket?.disconnect();
    };
  }, [sessionId]);

  return (
    <div>
      <h2>Live Attendance</h2>
      {error && <p style={{ color: "#8a0000" }}>{error}</p>}
      {!live && <p className="muted">Loading...</p>}
      {live && (
        <>
          <div className="card">
            <div className="row">
              <strong>Status:</strong> <span>{live.status}</span>
              <div style={{ flex: 1 }} />
              <strong>Present count:</strong> <span>{live.presentCount}</span>
            </div>
          </div>

          <h3>Marked students</h3>
          <table>
            <thead>
              <tr>
                <th>Enrollment</th>
                <th>Name</th>
                <th>Marked at</th>
              </tr>
            </thead>
            <tbody>
              {live.marked.map((m) => (
                <tr key={m.studentId}>
                  <td>{m.enrollmentNumber}</td>
                  <td>{m.name}</td>
                  <td>{new Date(m.markedAt).toLocaleString()}</td>
                </tr>
              ))}
              {live.marked.length === 0 && (
                <tr>
                  <td colSpan={3} className="muted">
                    Nobody has marked attendance yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

