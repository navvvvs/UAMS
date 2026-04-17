import React from "react";
import { Link } from "react-router-dom";
import { api } from "../../utils/api";

type Batch = { id: string; batchName: string; batchCode: string | null };

export function TeacherBatchesPage() {
  const [batches, setBatches] = React.useState<Batch[]>([]);
  const [batchName, setBatchName] = React.useState("");
  const [batchCode, setBatchCode] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  async function load() {
    setError(null);
    const res = await api.request<{ items: Batch[] }>("/api/v1/teacher/batches", { method: "GET" });
    setBatches(res.items);
  }

  React.useEffect(() => {
    void load();
  }, []);

  async function create() {
    setError(null);
    try {
      await api.request("/api/v1/teacher/batches", {
        method: "POST",
        body: JSON.stringify({ batchName, batchCode: batchCode || null })
      });
      setBatchName("");
      setBatchCode("");
      await load();
    } catch (e: any) {
      setError(e?.message || "Failed");
    }
  }

  return (
    <div>
      <h2>Your Batches</h2>
      <div className="card">
        <div className="row">
          <input value={batchName} onChange={(e) => setBatchName(e.target.value)} placeholder="Batch name" />
          <input value={batchCode} onChange={(e) => setBatchCode(e.target.value)} placeholder="Batch code (optional)" />
          <button onClick={create} disabled={!batchName}>
            Create batch
          </button>
        </div>
        {error && <p style={{ color: "#8a0000" }}>{error}</p>}
      </div>

      <table>
        <thead>
          <tr>
            <th>Batch</th>
            <th>Code</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {batches.map((b) => (
            <tr key={b.id}>
              <td>{b.batchName}</td>
              <td>{b.batchCode || "-"}</td>
              <td>
                <Link to={`/teacher/batches/${b.id}/upload`}>Upload roster</Link>
              </td>
            </tr>
          ))}
          {batches.length === 0 && (
            <tr>
              <td colSpan={3} className="muted">
                No batches yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

