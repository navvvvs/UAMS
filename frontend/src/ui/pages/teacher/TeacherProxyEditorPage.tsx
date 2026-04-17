import React from "react";
import { useParams } from "react-router-dom";
import { api } from "../../utils/api";

type Item = {
  studentId: string;
  enrollmentNumber: string;
  name: string;
  status: "PRESENT" | "ABSENT" | "FLAGGED_PROXY";
  proxyFlag: boolean;
  remarks: string;
};

export function TeacherProxyEditorPage() {
  const { sessionId } = useParams();
  const [items, setItems] = React.useState<Item[]>([]);
  const [status, setStatus] = React.useState<"DRAFT" | "ACTIVE" | "CLOSED">("DRAFT");
  const [error, setError] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  async function load() {
    if (!sessionId) return;
    setError(null);
    const res = await api.request<{ status: any; items: Item[] }>(`/api/v1/teacher/sessions/${sessionId}/attendance`, {
      method: "GET"
    });
    setItems(res.items);
    setStatus(res.status);
  }

  React.useEffect(() => {
    void load();
  }, [sessionId]);

  async function save(item: Item, patch: Partial<Pick<Item, "status" | "proxyFlag" | "remarks">>) {
    if (!sessionId) return;
    setBusyId(item.studentId);
    setError(null);
    try {
      await api.request(`/api/v1/teacher/sessions/${sessionId}/attendance/${item.studentId}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: patch.status,
          proxyFlag: patch.proxyFlag,
          remarks: patch.remarks
        })
      });
      await load();
    } catch (e: any) {
      setError(e?.message || "Failed to update");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <h2>Attendance Editor / Proxy Flag</h2>
      <p className="muted">
        Session status: <strong>{status}</strong>
      </p>
      {error && <p style={{ color: "#8a0000" }}>{error}</p>}
      <table>
        <thead>
          <tr>
            <th>Enrollment</th>
            <th>Name</th>
            <th>Status</th>
            <th>Proxy flag</th>
            <th>Remarks</th>
            <th>Save</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it) => (
            <Row key={it.studentId} item={it} busy={busyId === it.studentId} onSave={save} />
          ))}
          {items.length === 0 && (
            <tr>
              <td colSpan={6} className="muted">
                No roster records found for this session.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function Row(props: {
  item: Item;
  busy: boolean;
  onSave: (item: Item, patch: Partial<Pick<Item, "status" | "proxyFlag" | "remarks">>) => Promise<void>;
}) {
  const [status, setStatus] = React.useState<Item["status"]>(props.item.status);
  const [proxyFlag, setProxyFlag] = React.useState<boolean>(props.item.proxyFlag);
  const [remarks, setRemarks] = React.useState<string>(props.item.remarks || "");

  React.useEffect(() => {
    setStatus(props.item.status);
    setProxyFlag(props.item.proxyFlag);
    setRemarks(props.item.remarks || "");
  }, [props.item]);

  return (
    <tr>
      <td>{props.item.enrollmentNumber}</td>
      <td>{props.item.name}</td>
      <td>
        <select value={status} onChange={(e) => setStatus(e.target.value as any)}>
          <option value="PRESENT">PRESENT</option>
          <option value="ABSENT">ABSENT</option>
          <option value="FLAGGED_PROXY">FLAGGED_PROXY</option>
        </select>
      </td>
      <td>
        <select value={proxyFlag ? "yes" : "no"} onChange={(e) => setProxyFlag(e.target.value === "yes")}>
          <option value="no">No</option>
          <option value="yes">Yes</option>
        </select>
      </td>
      <td>
        <input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Remarks (optional)" />
      </td>
      <td>
        <button disabled={props.busy} onClick={() => props.onSave(props.item, { status, proxyFlag, remarks })}>
          {props.busy ? "Saving..." : "Save"}
        </button>
      </td>
    </tr>
  );
}

