import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { makeApp } from "../src/app";
import request from "supertest";
import { resetDb, createUser, prisma } from "./helpers";
import { Role } from "@prisma/client";

describe("session lifecycle + one-mark constraint", () => {
  const app = makeApp();

  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("teacher creates session, starts, student marks once, teacher stops", async () => {
    const teacher = await createUser("teacherY", Role.TEACHER, "Teacher@12345");
    const studentUser = await createUser("studentY", Role.STUDENT, "Student@12345");
    const batch = await prisma.batch.create({ data: { teacherId: teacher.id, batchName: "B2" } });
    const student = await prisma.student.create({
      data: { batchId: batch.id, name: "Stud", enrollmentNumber: "ENR-X", userId: studentUser.id }
    });

    const teacherLogin = await request(app).post("/api/v1/auth/login").send({ username: "teacherY", password: "Teacher@12345" });
    const teacherAccess = teacherLogin.body.accessToken as string;

    const created = await request(app)
      .post("/api/v1/teacher/sessions")
      .set("Authorization", `Bearer ${teacherAccess}`)
      .send({ batchId: batch.id, sessionDate: "2026-04-14" });
    expect(created.status).toBe(201);
    const sessionId = created.body.id as string;

    const started = await request(app)
      .post(`/api/v1/teacher/sessions/${sessionId}/start`)
      .set("Authorization", `Bearer ${teacherAccess}`)
      .send({});
    expect(started.status).toBe(200);

    const studentLogin = await request(app).post("/api/v1/auth/login").send({ username: "studentY", password: "Student@12345" });
    const studentAccess = studentLogin.body.accessToken as string;

    const mark1 = await request(app)
      .post(`/api/v1/student/sessions/${sessionId}/mark`)
      .set("Authorization", `Bearer ${studentAccess}`)
      .send({});
    expect(mark1.status).toBe(200);

    const mark2 = await request(app)
      .post(`/api/v1/student/sessions/${sessionId}/mark`)
      .set("Authorization", `Bearer ${studentAccess}`)
      .send({});
    expect(mark2.status).toBe(200);
    expect(mark2.body.alreadyMarked).toBe(true);

    const stopped = await request(app)
      .post(`/api/v1/teacher/sessions/${sessionId}/stop`)
      .set("Authorization", `Bearer ${teacherAccess}`)
      .send({});
    expect(stopped.status).toBe(200);

    const record = await prisma.attendanceRecord.findUnique({
      where: { classSessionId_studentId: { classSessionId: sessionId, studentId: student.id } }
    });
    expect(record?.status).toBe("PRESENT");
  });

  it("student cannot access teacher endpoints (RBAC)", async () => {
    const studentUser = await createUser("studentZ", Role.STUDENT, "Student@12345");
    const login = await request(app).post("/api/v1/auth/login").send({ username: "studentZ", password: "Student@12345" });
    const access = login.body.accessToken as string;
    const res = await request(app).post("/api/v1/teacher/batches").set("Authorization", `Bearer ${access}`).send({ batchName: "X" });
    expect(res.status).toBe(403);
  });
});

