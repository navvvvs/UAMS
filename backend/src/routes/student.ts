import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { badRequest, forbidden, notFound } from "../errors";
import { markAttendanceLimiter } from "../rateLimits";
import { audit } from "../audit";
import type { Server } from "socket.io";
import { emitLiveUpdate } from "../sockets";

export const studentRouter = Router();

const SessionParams = z.object({ sessionId: z.string().uuid() });

function getIo(req: any): Server | null {
  return (req.app.locals.io as Server | undefined) || null;
}

studentRouter.use(requireAuth, requireRole("STUDENT"));

studentRouter.post(
  "/sessions/:sessionId/mark",
  markAttendanceLimiter,
  validate({ params: SessionParams }),
  async (req, res, next) => {
    try {
      const { sessionId } = req.params as any as z.infer<typeof SessionParams>;
      const userId = req.auth!.sub;

      const student = await prisma.student.findFirst({ where: { userId } });
      if (!student) return next(forbidden());

      const session = await prisma.classSession.findUnique({
        where: { id: sessionId },
        include: { batch: true }
      });
      if (!session) return next(notFound());
      if (session.status !== "ACTIVE") {
        await audit(req, "ATTENDANCE_MARK_ATTEMPT", {
          actorUserId: userId,
          sessionId,
          metadata: { success: false, reason: "session_not_active" }
        });
        return next(badRequest("Attendance session is not active"));
      }
      if (student.batchId !== session.batchId) return next(forbidden());

      // One student, one mark per session enforced by unique constraint.
      const existing = await prisma.attendanceRecord.findUnique({
        where: { classSessionId_studentId: { classSessionId: sessionId, studentId: student.id } }
      });
      if (existing?.status === "PRESENT") {
        await audit(req, "ATTENDANCE_MARK_ATTEMPT", {
          actorUserId: userId,
          sessionId,
          metadata: { success: true, idempotent: true }
        });
        return res.json({ ok: true, alreadyMarked: true });
      }

      await prisma.attendanceRecord.upsert({
        where: { classSessionId_studentId: { classSessionId: sessionId, studentId: student.id } },
        create: {
          classSessionId: sessionId,
          studentId: student.id,
          status: "PRESENT",
          markedAt: new Date(),
          markedBy: userId,
          proxyFlag: false
        },
        update: {
          status: "PRESENT",
          markedAt: new Date(),
          markedBy: userId
        }
      });

      await audit(req, "ATTENDANCE_MARK_ATTEMPT", {
        actorUserId: userId,
        sessionId,
        metadata: { success: true }
      });

      const io = getIo(req);
      if (io) await emitLiveUpdate(io, sessionId);
      return res.json({ ok: true });
    } catch {
      next(badRequest("Unable to mark attendance"));
    }
  }
);

studentRouter.get("/attendance/me", async (req, res, next) => {
  try {
    const userId = req.auth!.sub;
    const student = await prisma.student.findFirst({
      where: { userId },
      include: { batch: true }
    });
    if (!student) return next(forbidden());

    const history = await prisma.attendanceRecord.findMany({
      where: { studentId: student.id },
      include: { classSession: { include: { batch: true } } },
      orderBy: { classSession: { sessionDate: "desc" } }
    });

    const present = history.filter((h) => h.status === "PRESENT").length;
    const total = history.length;
    const percentage = total === 0 ? 0 : (present / total) * 100;

    // Active sessions for this student's batch
    const activeSessions = await prisma.classSession.findMany({
      where: { batchId: student.batchId, status: "ACTIVE" },
      include: { batch: true },
      orderBy: { startTime: "desc" }
    });

    res.json({
      totals: { present, total, percentage },
      activeSessions: activeSessions.map((s) => ({
        sessionId: s.id,
        sessionDate: s.sessionDate.toISOString().slice(0, 10),
        batchName: s.batch.batchName,
        status: s.status
      })),
      history: history.map((h) => ({
        sessionId: h.classSessionId,
        sessionDate: h.classSession.sessionDate.toISOString().slice(0, 10),
        batchName: h.classSession.batch.batchName,
        status: h.status,
        proxyFlag: h.proxyFlag
      }))
    });
  } catch {
    next(badRequest("Unable to load attendance"));
  }
});

