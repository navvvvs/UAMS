import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { makeApp } from "../src/app";
import request from "supertest";
import { resetDb, createUser, prisma } from "./helpers";
import { Role } from "@prisma/client";

describe("security negative tests", () => {
  const app = makeApp();

  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("SQL injection payload in username does not bypass login", async () => {
    await createUser("victim", Role.ADMIN, "Admin@12345");
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ username: "victim' OR 1=1 --", password: "anything" });
    expect(res.status).toBe(401);
  });
});

