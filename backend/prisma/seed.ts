import argon2 from "argon2";
import { PrismaClient, Role, SessionStatus, AttendanceStatus } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const adminPasswordHash = await argon2.hash("Admin@12345", { type: argon2.argon2id });
  const teacherPasswordHash = await argon2.hash("Teacher@12345", { type: argon2.argon2id });
  const studentPasswordHash = await argon2.hash("Student@12345", { type: argon2.argon2id });

  const admin = await prisma.user.upsert({
    where: { username: "admin" },
    update: {},
    create: {
      username: "admin",
      passwordHash: adminPasswordHash,
      role: Role.ADMIN
    }
  });

  const teacher = await prisma.user.upsert({
    where: { username: "teacher1" },
    update: {},
    create: {
      username: "teacher1",
      passwordHash: teacherPasswordHash,
      role: Role.TEACHER
    }
  });

  const batch = await prisma.batch.create({
    data: {
      teacherId: teacher.id,
      batchName: "CSE 2026 - A",
      batchCode: "CSE-2026-A"
    }
  });

  const studentUsers = await Promise.all(
    ["S1001", "S1002", "S1003"].map((username) =>
      prisma.user.upsert({
        where: { username },
        update: {},
        create: { username, passwordHash: studentPasswordHash, role: Role.STUDENT }
      })
    )
  );

  const students = await Promise.all(
    [
      { name: "Aarav Kumar", enrollmentNumber: "ENR-2026-0001", userId: studentUsers[0]!.id },
      { name: "Diya Sharma", enrollmentNumber: "ENR-2026-0002", userId: studentUsers[1]!.id },
      { name: "Kabir Singh", enrollmentNumber: "ENR-2026-0003", userId: studentUsers[2]!.id }
    ].map((s) =>
      prisma.student.upsert({
        where: { enrollmentNumber: s.enrollmentNumber },
        update: { name: s.name, batchId: batch.id, userId: s.userId },
        create: { name: s.name, enrollmentNumber: s.enrollmentNumber, batchId: batch.id, userId: s.userId }
      })
    )
  );

  const today = new Date();
  const session = await prisma.classSession.create({
    data: {
      batchId: batch.id,
      sessionDate: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())),
      status: SessionStatus.DRAFT,
      createdBy: teacher.id
    }
  });

  // Create default ABSENT rows so teacher can edit even if student didn't mark
  await prisma.attendanceRecord.createMany({
    data: students.map((st) => ({
      classSessionId: session.id,
      studentId: st.id,
      status: AttendanceStatus.ABSENT
    })),
    skipDuplicates: true
  });

  await prisma.auditLog.create({
    data: {
      actorUserId: admin.id,
      action: "SEED_COMPLETED",
      metadata: { batchId: batch.id, sessionId: session.id }
    }
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });

