import type { Request } from "express";
import { prisma } from "./prisma";

export async function audit(req: Request, action: string, opts?: {
  targetType?: string;
  targetId?: string;
  sessionId?: string;
  actorUserId?: string | null;
  metadata?: unknown;
}) {
  const actorUserId = opts?.actorUserId ?? req.auth?.sub ?? null;
  const ip =
    (typeof req.headers["x-forwarded-for"] === "string" ? req.headers["x-forwarded-for"].split(",")[0] : undefined) ||
    req.ip;

  await prisma.auditLog.create({
    data: {
      actorUserId,
      action,
      targetType: opts?.targetType,
      targetId: opts?.targetId,
      sessionId: opts?.sessionId,
      ipAddress: ip || undefined,
      userAgent: req.headers["user-agent"],
      metadata: (opts?.metadata as any) ?? undefined
    }
  });
}

