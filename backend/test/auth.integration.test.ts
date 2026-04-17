import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";

process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || "x".repeat(64);
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "y".repeat(64);
process.env.CORS_ALLOWLIST = process.env.CORS_ALLOWLIST || "http://localhost:5173";
process.env.REFRESH_COOKIE_SAMESITE = process.env.REFRESH_COOKIE_SAMESITE || "strict";
process.env.REFRESH_COOKIE_NAME = process.env.REFRESH_COOKIE_NAME || "uams_refresh";
process.env.CSRF_COOKIE_NAME = process.env.CSRF_COOKIE_NAME || "uams_csrf";
process.env.MAX_JSON_BODY_BYTES = process.env.MAX_JSON_BODY_BYTES || "200000";
process.env.MAX_UPLOAD_BYTES = process.env.MAX_UPLOAD_BYTES || "2000000";
process.env.JWT_ISSUER = process.env.JWT_ISSUER || "uams";
process.env.JWT_AUDIENCE = process.env.JWT_AUDIENCE || "uams-web";
process.env.JWT_ACCESS_TTL_SECONDS = process.env.JWT_ACCESS_TTL_SECONDS || "900";
process.env.JWT_REFRESH_TTL_SECONDS = process.env.JWT_REFRESH_TTL_SECONDS || "2592000";

import { makeApp } from "../src/app";
import request from "supertest";
import { resetDb, createUser, prisma } from "./helpers";
import { Role } from "@prisma/client";

describe("auth flow", () => {
  const app = makeApp();

  beforeAll(async () => {
    await resetDb();
  });

  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("login returns access token and sets refresh+csrf cookies", async () => {
    await createUser("teacherA", Role.TEACHER, "Teacher@12345");
    const res = await request(app).post("/api/v1/auth/login").send({ username: "teacherA", password: "Teacher@12345" });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    const setCookie = res.headers["set-cookie"] as string[] | undefined;
    expect(setCookie?.join(";")).toContain("uams_refresh=");
    expect(setCookie?.join(";")).toContain("uams_csrf=");
  });

  it("refresh rotates token and requires csrf", async () => {
    await createUser("adminA", Role.ADMIN, "Admin@12345");
    const login = await request(app).post("/api/v1/auth/login").send({ username: "adminA", password: "Admin@12345" });
    const cookies = login.headers["set-cookie"] as string[];
    const csrf = cookies.find((c) => c.startsWith("uams_csrf="))!.split(";")[0]!.split("=")[1]!;

    const refreshNoCsrf = await request(app).post("/api/v1/auth/refresh").set("Cookie", cookies).send({});
    expect(refreshNoCsrf.status).toBe(401);

    const refresh = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", cookies)
      .set("x-csrf-token", csrf)
      .send({});
    expect(refresh.status).toBe(200);
    expect(refresh.body.accessToken).toBeTruthy();

    // Old token should now be revoked in DB
    const tokens = await prisma.refreshToken.findMany({ include: { user: true } });
    expect(tokens.length).toBe(2);
    expect(tokens.filter((t) => t.revokedAt !== null).length).toBe(1);
  });
});

