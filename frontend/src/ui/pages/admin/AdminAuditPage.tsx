import React from "react";
import { api } from "../../utils/api";

type Audit = { id: string; createdAt: string; action: string; actorUserId: string | null; targetType: string | null; metadata: any };

export function AdminAuditPage() {
  const [items, setItems] = React.useState<Audit[]>([]);

  async function load() {
    const res = await api.request<{ items: Audit[] }>("/api/v1/admin/audit/logs", { method: "GET" });
    setItems(res.items);
  }

  React.useEffect(() => {
    void load();
  }, []);

  return (
    <div>
      <h2>Audit Logs</h2>
      <p className="muted">Security-relevant events (login attempts, role changes, attendance actions).</p>
      <table>
        <thead>
          <tr>
            <th>Time</th>
            <th>Action</th>
            <th>Actor</th>
            <th>Target</th>
            <th>Metadata</th>
          </tr>
        </thead>
        <tbody>
          {items.map((a) => (
            <tr key={a.id}>
              <td>{new Date(a.createdAt).toLocaleString()}</td>
              <td>{a.action}</td>
              <td>{a.actorUserId || "-"}</td>
              <td>{a.targetType || "-"}</td>
              <td>
                <pre style={{ margin: 0, whiteSpace: "pre-wrap" }}>{JSON.stringify(a.metadata, null, 2)}</pre>
              </td>
            </tr>
          ))}
          {items.length === 0 && (
            <tr>
              <td colSpan={5} className="muted">
                No logs yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

