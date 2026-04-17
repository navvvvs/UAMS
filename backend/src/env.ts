import "dotenv/config";
import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ALLOWLIST: z.string().default("http://localhost:5173,http://127.0.0.1:5173"),

  JWT_ISSUER: z.string().min(1).default("uams"),
  JWT_AUDIENCE: z.string().min(1).default("uams-web"),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  JWT_REFRESH_TTL_SECONDS: z.coerce.number().int().positive().default(60 * 60 * 24 * 30),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),

  REFRESH_COOKIE_NAME: z.string().min(1).default("uams_refresh"),
  CSRF_COOKIE_NAME: z.string().min(1).default("uams_csrf"),
  REFRESH_COOKIE_SECURE: z
    .string()
    .default("false")
    .transform((v) => v === "true"),
  REFRESH_COOKIE_SAMESITE: z.enum(["lax", "strict", "none"]).default("lax"),

  MAX_JSON_BODY_BYTES: z.coerce.number().int().positive().default(200_000),
  MAX_UPLOAD_BYTES: z.coerce.number().int().positive().default(2_000_000)
});

export type Env = z.infer<typeof EnvSchema>;

export const env: Env = EnvSchema.parse(process.env);

const parsedAllowlist = env.CORS_ALLOWLIST.split(",")
  .map((s) => s.trim())
  .filter(Boolean);

// Be forgiving for common local-dev hostnames (ports differ by env).
// This also prevents confusing CORS failures when the browser opens Vite on 127.0.0.1.
export const corsAllowlist = Array.from(
  new Set([...parsedAllowlist, "http://localhost:5173", "http://127.0.0.1:5173"])
);

