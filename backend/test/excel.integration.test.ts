import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { makeApp } from "../src/app";
import request from "supertest";
import { resetDb, createUser, prisma } from "./helpers";
import { Role } from "@prisma/client";
import * as XLSX from "xlsx";

describe("excel import", () => {
  const app = makeApp();

  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("imports valid rows and reports invalid", async () => {
    const teacher = await createUser("teacherX", Role.TEACHER, "Teacher@12345");
    const batch = await prisma.batch.create({ data: { teacherId: teacher.id, batchName: "B1", batchCode: "B1" } });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet([
      { name: "Alice", enrollment_number: "E1" },
      { name: "", enrollment_number: "E2" },
      { name: "Bob", enrollment_number: "" }
    ]);
    XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

    const login = await request(app).post("/api/v1/auth/login").send({ username: "teacherX", password: "Teacher@12345" });
    const access = login.body.accessToken as string;

    const res = await request(app)
      .post(`/api/v1/teacher/batches/${batch.id}/students/import-excel`)
      .set("Authorization", `Bearer ${access}`)
      .attach("file", buf, { filename: "roster.xlsx", contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });

    expect(res.status).toBe(200);
    expect(res.body.insertedCount).toBe(1);
    expect(res.body.rowErrors.length).toBe(2);
  });
});

