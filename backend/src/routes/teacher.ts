import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { upload } from "../upload";
import { badRequest, forbidden, notFound } from "../errors";
import { audit } from "../audit";
import * as XLSX from "xlsx";
import { emitLiveUpdate, buildLivePayload } from "../sockets";
import type { Server } from "socket.io";

export const teacherRouter = Router();

const BatchBody = z.object({
  batchName: z.string().min(1).max(150),
  batchCode: z.string().max(50).nullable().optional()
});

const BatchParams = z.object({ batchId: z.string().uuid() });
const SessionParams = z.object({ sessionId: z.string().uuid() });
const AttendanceParams = z.object({ sessionId: z.string().uuid(), studentId: z.string().uuid() });

const CreateSessionBody = z.object({
  batchId: z.string().uuid(),
  sessionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
});

const PatchAttendanceBody = z.object({
  status: z.enum(["PRESENT", "ABSENT", "FLAGGED_PROXY"]).optional(),
  proxyFlag: z.boolean().optional(),
  remarks: z.string().max(500).nullable().optional()
});

// In-process Socket.IO server reference, set by server.ts via app.locals in production.
function getIo(req: any): Server | null {
  return (req.app.locals.io as Server | undefined) || null;
}

teacherRouter.use(requireAuth, requireRole("TEACHER"));

teacherRouter.get("/batches", async (req, res) => {
  const items = await prisma.batch.findMany({
    where: { teacherId: req.auth!.sub },
    orderBy: { createdAt: "desc" },
    select: { id: true, batchName: true, batchCode: true }
  });
  res.json({ items });
});

teacherRouter.post("/batches", validate({ body: BatchBody }), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof BatchBody>;
    const created = await prisma.batch.create({
      data: {
        teacherId: req.auth!.sub,
        batchName: body.batchName,
        batchCode: body.batchCode ?? null
      }
    });
    await audit(req, "TEACHER_BATCH_CREATED", { targetType: "Batch", targetId: created.id });
    res.status(201).json({ id: created.id });
  } catch (e: any) {
    next(badRequest("Unable to create batch"));
  }
});

teacherRouter.post(
  "/batches/:batchId/students/import-excel",
  validate({ params: BatchParams }),
  upload.single("file"),
  async (req, res, next) => {
    try {
      const { batchId } = req.params as any as z.infer<typeof BatchParams>;
      const batch = await prisma.batch.findUnique({ where: { id: batchId } });
      if (!batch) return next(notFound());
      if (batch.teacherId !== req.auth!.sub) return next(forbidden());

      if (!req.file) return next(badRequest("File required"));
      const original = req.file.originalname.toLowerCase();
      if (!(original.endsWith(".xlsx") || original.endsWith(".xls"))) return next(badRequest("Invalid file type"));

      // Parse first sheet
      const wb = XLSX.read(req.file.buffer, { type: "buffer" });
      const sheetName = wb.SheetNames[0];
      if (!sheetName) return next(badRequest("Empty workbook"));
      const ws = wb.Sheets[sheetName];
      const json = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: "" });

      // Normalize headers: expect name + enrollment_number
      const rows = json.map((r, idx) => ({
        rowNumber: idx + 2,
        name: String(r["name"] ?? r["Name"] ?? r["NAME"] ?? "").trim(),
        enrollment_number: String(r["enrollment_number"] ?? r["Enrollment Number"] ?? r["enrollment"] ?? "").trim()
      }));

      const rowErrors: { rowNumber: number; message: string }[] = [];
      const seen = new Set<string>();
      const valid: { name: string; enrollmentNumber: string }[] = [];

      for (const r of rows) {
        if (!r.name) rowErrors.push({ rowNumber: r.rowNumber, message: "Missing name" });
        if (!r.enrollment_number) rowErrors.push({ rowNumber: r.rowNumber, message: "Missing enrollment_number" });
        if (!r.name || !r.enrollment_number) continue;
        const key = r.enrollment_number.toLowerCase();
        if (seen.has(key)) {
          rowErrors.push({ rowNumber: r.rowNumber, message: "Duplicate enrollment_number in file" });
          continue;
        }
        seen.add(key);
        valid.push({ name: r.name, enrollmentNumber: r.enrollment_number });
      }

      // Transaction: insert valid rows; skip duplicates at DB level with report
      const existing = await prisma.student.findMany({
        where: { enrollmentNumber: { in: valid.map((v) => v.enrollmentNumber) } },
        select: { enrollmentNumber: true }
      });
      const existingSet = new Set(existing.map((e) => e.enrollmentNumber.toLowerCase()));

      const toInsert = valid.filter((v) => !existingSet.has(v.enrollmentNumber.toLowerCase()));
      const skippedExisting = valid.length - toInsert.length;

      const inserted = await prisma.$transaction(async (tx) => {
        const created = await tx.student.createMany({
          data: toInsert.map((v) => ({ batchId, name: v.name, enrollmentNumber: v.enrollmentNumber })),
          skipDuplicates: true
        });
        return created.count;
      });

      await audit(req, "TEACHER_ROSTER_IMPORTED", {
        targetType: "Batch",
        targetId: batchId,
        metadata: { inserted, skippedExisting, rowErrorsCount: rowErrors.length }
      });

      res.json({
        insertedCount: inserted,
        skippedExistingCount: skippedExisting,
        rowErrors
      });
    } catch (e) {
      next(badRequest("Failed to import Excel"));
    }
  }
);

teacherRouter.get("/sessions", async (req, res) => {
  const items = await prisma.classSession.findMany({
    where: { batch: { teacherId: req.auth!.sub } },
    orderBy: { createdAt: "desc" },
    select: { id: true, batchId: true, sessionDate: true, status: true }
  });
  res.json({
    items: items.map((s) => ({ ...s, sessionDate: s.sessionDate.toISOString().slice(0, 10) }))
  });
});

teacherRouter.post("/sessions", validate({ body: CreateSessionBody }), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof CreateSessionBody>;
    const batch = await prisma.batch.findUnique({ where: { id: body.batchId } });
    if (!batch) return next(notFound());
    if (batch.teacherId !== req.auth!.sub) return next(forbidden());

    const session = await prisma.classSession.create({
      data: {
        batchId: body.batchId,
        sessionDate: new Date(body.sessionDate + "T00:00:00.000Z"),
        status: "DRAFT",
        createdBy: req.auth!.sub
      }
    });

    // Pre-create ABSENT rows for roster at time of session creation (teacher can edit later)
    const students = await prisma.student.findMany({ where: { batchId: body.batchId }, select: { id: true } });
    if (students.length) {
      await prisma.attendanceRecord.createMany({
        data: students.map((st) => ({ classSessionId: session.id, studentId: st.id, status: "ABSENT" })),
        skipDuplicates: true
      });
    }

    await audit(req, "TEACHER_SESSION_CREATED", { targetType: "ClassSession", targetId: session.id, sessionId: session.id });
    res.status(201).json({ id: session.id });
  } catch {
    next(badRequest("Unable to create session"));
  }
});

teacherRouter.post("/sessions/:sessionId/start", validate({ params: SessionParams }), async (req, res, next) => {
  try {
    const { sessionId } = req.params as any as z.infer<typeof SessionParams>;
    const session = await prisma.classSession.findUnique({ where: { id: sessionId }, include: { batch: true } });
    if (!session) return next(notFound());
    if (session.batch.teacherId !== req.auth!.sub) return next(forbidden());
    if (session.status !== "DRAFT") return next(badRequest("Invalid session state"));

    await prisma.classSession.update({
      where: { id: sessionId },
      data: { status: "ACTIVE", startTime: new Date() }
    });

    await audit(req, "TEACHER_SESSION_STARTED", { targetType: "ClassSession", targetId: sessionId, sessionId });

    const io = getIo(req);
    if (io) await emitLiveUpdate(io, sessionId);
    res.json({ ok: true });
  } catch {
    next(badRequest("Unable to start session"));
  }
});

teacherRouter.post("/sessions/:sessionId/stop", validate({ params: SessionParams }), async (req, res, next) => {
  try {
    const { sessionId } = req.params as any as z.infer<typeof SessionParams>;
    const session = await prisma.classSession.findUnique({ where: { id: sessionId }, include: { batch: true } });
    if (!session) return next(notFound());
    if (session.batch.teacherId !== req.auth!.sub) return next(forbidden());
    if (session.status !== "ACTIVE") return next(badRequest("Invalid session state"));

    await prisma.classSession.update({
      where: { id: sessionId },
      data: { status: "CLOSED", endTime: new Date() }
    });

    await audit(req, "TEACHER_SESSION_STOPPED", { targetType: "ClassSession", targetId: sessionId, sessionId });

    const io = getIo(req);
    if (io) await emitLiveUpdate(io, sessionId);
    res.json({ ok: true });
  } catch {
    next(badRequest("Unable to stop session"));
  }
});

teacherRouter.get("/sessions/:sessionId/live", validate({ params: SessionParams }), async (req, res, next) => {
  try {
    const { sessionId } = req.params as any as z.infer<typeof SessionParams>;
    const session = await prisma.classSession.findUnique({ where: { id: sessionId }, include: { batch: true } });
    if (!session) return next(notFound());
    if (session.batch.teacherId !== req.auth!.sub) return next(forbidden());
    const payload = await buildLivePayload(sessionId);
    res.json(payload);
  } catch (e) {
    next(badRequest("Unable to get live state"));
  }
});

teacherRouter.get("/sessions/:sessionId/attendance", validate({ params: SessionParams }), async (req, res, next) => {
  try {
    const { sessionId } = req.params as any as z.infer<typeof SessionParams>;
    const session = await prisma.classSession.findUnique({ where: { id: sessionId }, include: { batch: true } });
    if (!session) return next(notFound());
    if (session.batch.teacherId !== req.auth!.sub) return next(forbidden());

    const records = await prisma.attendanceRecord.findMany({
      where: { classSessionId: sessionId },
      include: { student: true },
      orderBy: { student: { enrollmentNumber: "asc" } }
    });

    res.json({
      sessionId,
      sessionDate: session.sessionDate.toISOString().slice(0, 10),
      status: session.status,
      items: records.map((r) => ({
        studentId: r.studentId,
        enrollmentNumber: r.student.enrollmentNumber,
        name: r.student.name,
        status: r.status,
        proxyFlag: r.proxyFlag,
        remarks: r.remarks ?? ""
      }))
    });
  } catch {
    next(badRequest("Unable to load attendance list"));
  }
});

teacherRouter.patch(
  "/sessions/:sessionId/attendance/:studentId",
  validate({ params: AttendanceParams, body: PatchAttendanceBody }),
  async (req, res, next) => {
    try {
      const { sessionId, studentId } = req.params as any as z.infer<typeof AttendanceParams>;
      const body = req.body as z.infer<typeof PatchAttendanceBody>;

      const session = await prisma.classSession.findUnique({ where: { id: sessionId }, include: { batch: true } });
      if (!session) return next(notFound());
      if (session.batch.teacherId !== req.auth!.sub) return next(forbidden());

      // Ensure student is in same batch (IDOR protection)
      const student = await prisma.student.findUnique({ where: { id: studentId } });
      if (!student || student.batchId !== session.batchId) return next(forbidden());

      const updated = await prisma.attendanceRecord.update({
        where: { classSessionId_studentId: { classSessionId: sessionId, studentId } },
        data: {
          status: body.status,
          proxyFlag: body.proxyFlag,
          remarks: body.remarks ?? undefined
        }
      });

      await audit(req, "TEACHER_ATTENDANCE_OVERRIDE", {
        targetType: "AttendanceRecord",
        targetId: updated.id,
        sessionId,
        metadata: { studentId, ...body }
      });

      const io = getIo(req);
      if (io) await emitLiveUpdate(io, sessionId);

      res.json({ ok: true });
    } catch (e) {
      next(badRequest("Unable to update attendance"));
    }
  }
);

