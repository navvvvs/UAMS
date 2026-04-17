import React from "react";
import { Link, useSearchParams } from "react-router-dom";
import { z } from "zod";
import { useAuth } from "../state/auth";
import { api } from "../utils/api";

const LoginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1)
});

export function LoginPage() {
  const { setAuth } = useAuth();
  const [params] = useSearchParams();
  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = LoginSchema.safeParse({ username, password });
    if (!parsed.success) return setError("Enter username and password.");

    setBusy(true);
    try {
      const res = await api.request<{ accessToken: string; user: { id: string; username: string; role: any } }>(
        "/api/v1/auth/login",
        { method: "POST", body: JSON.stringify(parsed.data) }
      );
      setAuth({ accessToken: res.accessToken, user: res.user });
      window.location.href = "/";
    } catch (e: any) {
      setError(e?.message || "Login failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card cardSurface authCard">
      <h2>Login</h2>
      <p className="muted">Use your university credentials.</p>

      {params.get("signup") === "1" && <div className="alert success">Account created. Please log in.</div>}

      <form onSubmit={submit} className="form">
        <label className="field">
          <div className="fieldLabel">Username</div>
          <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" />
        </label>
        <label className="field">
          <div className="fieldLabel">Password</div>
          <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" type="password" />
        </label>
        <button disabled={busy} type="submit">
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>

      {error && <div className="alert error">{error}</div>}

      <div className="subtle" style={{ marginTop: 10 }}>
        New here? <Link to="/signup">Create an account</Link>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <strong>Seed demo accounts</strong>
        <ul>
          <li>admin / Admin@12345</li>
          <li>teacher1 / Teacher@12345</li>
          <li>S1001 / Student@12345</li>
        </ul>
      </div>
    </div>
  );
}

