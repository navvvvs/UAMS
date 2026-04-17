import type { Server } from "socket.io";
import { verifyAccessToken } from "./auth/jwt";
import { prisma } from "./prisma";
import { forbidden } from "./errors";

export function registerSocketHandlers(io: Server) {
  io.use((socket, next) => {
    try {
      const token = (socket.handshake.auth?.token as string | undefined) || "";
      const claims = verifyAccessToken(token);
      (socket.data as any).auth = claims;
      next();
    } catch {
      next(new Error("Unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    socket.on("teacher:join_session", async (payload: { sessionId: string }) => {
      const auth = (socket.data as any).auth as { sub: string; role: string };
      if (auth.role !== "TEACHER") return socket.emit("error", { message: "Forbidden" });

      const session = await prisma.classSession.findUnique({
        where: { id: payload.sessionId },
        include: { batch: true }
      });
      if (!session) return socket.emit("error", { message: "Not found" });
      if (session.batch.teacherId !== auth.sub) return socket.emit("error", { message: "Forbidden" });

      const room = `session:${payload.sessionId}`;
      await socket.join(room);

      const live = await buildLivePayload(payload.sessionId);
      socket.emit("session:live_update", live);
    });
  });
}

export async function emitLiveUpdate(io: Server, sessionId: string) {
  const room = `session:${sessionId}`;
  const live = await buildLivePayload(sessionId);
  io.to(room).emit("session:live_update", live);
}

export async function buildLivePayload(sessionId: string) {
  const session = await prisma.classSession.findUnique({
    where: { id: sessionId },
    include: { batch: true }
  });
  if (!session) throw forbidden("Not found");

  const present = await prisma.attendanceRecord.findMany({
    where: { classSessionId: sessionId, status: "PRESENT" },
    include: { student: true },
    orderBy: { markedAt: "asc" }
  });

  return {
    sessionId,
    status: session.status,
    presentCount: present.length,
    marked: present.map((r) => ({
      studentId: r.studentId,
      enrollmentNumber: r.student.enrollmentNumber,
      name: r.student.name,
      markedAt: r.markedAt?.toISOString() || new Date().toISOString()
    }))
  };
}

