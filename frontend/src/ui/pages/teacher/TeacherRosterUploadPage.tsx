import React from "react";
import { useParams } from "react-router-dom";

export function TeacherRosterUploadPage() {
  const { batchId } = useParams();
  const [file, setFile] = React.useState<File | null>(null);
  const [result, setResult] = React.useState<any>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const baseUrl = (import.meta as any).env?.VITE_API_BASE_URL || "http://localhost:4000";

  async function upload() {
    if (!batchId || !file) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`${baseUrl}/api/v1/teacher/batches/${batchId}/students/import-excel`, {
        method: "POST",
        credentials: "include",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("uams_access") || ""}`
        },
        body: form
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.message || "Upload failed");
      setResult(json);
    } catch (e: any) {
      setError(e?.message || "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h2>Roster Upload</h2>
      <p className="muted">Excel must have headers: <strong>name</strong>, <strong>enrollment_number</strong>.</p>
      <div className="card">
        <div className="row">
          <input type="file" accept=".xlsx,.xls" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          <button disabled={!file || busy} onClick={upload}>
            {busy ? "Uploading..." : "Upload Excel"}
          </button>
        </div>
        {error && <p style={{ color: "#8a0000" }}>{error}</p>}
        {result && (
          <div className="card">
            <pre style={{ margin: 0, whiteSpace: "pre-wrap" }}>{JSON.stringify(result, null, 2)}</pre>
          </div>
        )}
      </div>
    </div>
  );
}

