import React from "react";
import { api } from "../../utils/api";

type User = { id: string; username: string; role: "ADMIN" | "TEACHER" | "STUDENT"; isActive: boolean };

export function AdminUsersPage() {
  const [items, setItems] = React.useState<User[]>([]);
  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [role, setRole] = React.useState<User["role"]>("STUDENT");
  const [error, setError] = React.useState<string | null>(null);

  async function load() {
    const res = await api.request<{ items: User[] }>("/api/v1/admin/users", { method: "GET" });
    setItems(res.items);
  }

  React.useEffect(() => {
    void load();
  }, []);

  async function create() {
    setError(null);
    try {
      await api.request("/api/v1/admin/users", {
        method: "POST",
        body: JSON.stringify({ username, password, role })
      });
      setUsername("");
      setPassword("");
      setRole("STUDENT");
      await load();
    } catch (e: any) {
      setError(e?.message || "Failed");
    }
  }

  async function setUserRole(userId: string, newRole: User["role"]) {
    await api.request(`/api/v1/admin/users/${userId}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role: newRole })
    });
    await load();
  }

  return (
    <div>
      <h2>User Management</h2>
      <div className="card">
        <div className="row">
          <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" />
          <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Temp password" />
          <select value={role} onChange={(e) => setRole(e.target.value as any)}>
            <option value="STUDENT">STUDENT</option>
            <option value="TEACHER">TEACHER</option>
            <option value="ADMIN">ADMIN</option>
          </select>
          <button disabled={!username || !password} onClick={create}>
            Create user
          </button>
        </div>
        {error && <p style={{ color: "#8a0000" }}>{error}</p>}
      </div>

      <table>
        <thead>
          <tr>
            <th>Username</th>
            <th>Role</th>
            <th>Active</th>
            <th>Change role</th>
          </tr>
        </thead>
        <tbody>
          {items.map((u) => (
            <tr key={u.id}>
              <td>{u.username}</td>
              <td>{u.role}</td>
              <td>{u.isActive ? "Yes" : "No"}</td>
              <td className="row">
                <button onClick={() => setUserRole(u.id, "STUDENT")}>STUDENT</button>
                <button onClick={() => setUserRole(u.id, "TEACHER")}>TEACHER</button>
                <button onClick={() => setUserRole(u.id, "ADMIN")}>ADMIN</button>
              </td>
            </tr>
          ))}
          {items.length === 0 && (
            <tr>
              <td colSpan={4} className="muted">
                No users.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

