import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";
import { api } from "../utils/api";

const SignupSchema = z
  .object({
    username: z.string().min(3, "Username must be at least 3 characters").max(100),
    password: z.string().min(8, "Password must be at least 8 characters").max(200),
    confirmPassword: z.string().min(8).max(200)
  })
  .refine((v) => v.password === v.confirmPassword, { message: "Passwords do not match", path: ["confirmPassword"] });

export function SignupPage() {
  const nav = useNavigate();
  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = SignupSchema.safeParse({ username, password, confirmPassword });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message || "Invalid input");

    setBusy(true);
    try {
      await api.request("/api/v1/auth/signup", {
        method: "POST",
        body: JSON.stringify({ username: parsed.data.username, password: parsed.data.password })
      });
      nav("/login?signup=1");
    } catch (e: any) {
      setError(e?.message || "Sign up failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card cardSurface authCard">
      <h2>Create account</h2>
      <p className="muted">This creates a new Student account.</p>

      <form onSubmit={submit} className="form">
        <label className="field">
          <div className="fieldLabel">Username</div>
          <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. S1234" />
        </label>
        <label className="field">
          <div className="fieldLabel">Password</div>
          <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Create a strong password" type="password" />
        </label>
        <label className="field">
          <div className="fieldLabel">Confirm password</div>
          <input value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Re-enter password" type="password" />
        </label>

        <button disabled={busy} type="submit">
          {busy ? "Creating..." : "Sign up"}
        </button>
      </form>

      {error && <div className="alert error">{error}</div>}
      <div className="subtle" style={{ marginTop: 10 }}>
        Already have an account? <Link to="/login">Login</Link>
      </div>
    </div>
  );
}

