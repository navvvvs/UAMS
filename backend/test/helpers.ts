import request from "supertest";
import { PrismaClient, Role } from "@prisma/client";
import argon2 from "argon2";

export const prisma = new PrismaClient();

export async function resetDb() {
  // Order independent reset
  await prisma.auditLog.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.attendanceRecord.deleteMany();
  await prisma.classSession.deleteMany();
  await prisma.student.deleteMany();
  await prisma.batch.deleteMany();
  await prisma.user.deleteMany();
}

export async function createUser(username: string, role: Role, password = "Password@12345") {
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  return prisma.user.create({ data: { username, role, passwordHash } });
}

export async function login(app: any, username: string, password: string) {
  const res = await request(app).post("/api/v1/auth/login").send({ username, password });
  return res;
}

