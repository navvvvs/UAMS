import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { badRequest, notFound } from "../errors";
import { hashPassword } from "../auth/password";
import { audit } from "../audit";

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole("ADMIN"));

const CreateUserBody = z.object({
  username: z.string().min(1).max(100),
  password: z.string().min(8).max(200),
  role: z.enum(["ADMIN", "TEACHER", "STUDENT"])
});

const UserParams = z.object({ userId: z.string().uuid() });

const PatchRoleBody = z.object({
  role: z.enum(["ADMIN", "TEACHER", "STUDENT"])
});

adminRouter.get("/users", async (_req, res) => {
  const items = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    select: { id: true, username: true, role: true, isActive: true }
  });
  res.json({ items });
});

adminRouter.post("/users", validate({ body: CreateUserBody }), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof CreateUserBody>;
    const passwordHash = await hashPassword(body.password);
    const created = await prisma.user.create({
      data: { username: body.username, passwordHash, role: body.role }
    });
    await audit(req, "ADMIN_USER_CREATED", { targetType: "User", targetId: created.id, metadata: { role: body.role } });
    res.status(201).json({ id: created.id });
  } catch {
    next(badRequest("Unable to create user"));
  }
});

adminRouter.patch("/users/:userId/role", validate({ params: UserParams, body: PatchRoleBody }), async (req, res, next) => {
  try {
    const { userId } = req.params as any as z.infer<typeof UserParams>;
    const body = req.body as z.infer<typeof PatchRoleBody>;
    const existing = await prisma.user.findUnique({ where: { id: userId } });
    if (!existing) return next(notFound());
    const updated = await prisma.user.update({ where: { id: userId }, data: { role: body.role } });
    await audit(req, "ADMIN_ROLE_CHANGED", {
      targetType: "User",
      targetId: userId,
      metadata: { from: existing.role, to: body.role }
    });
    res.json({ ok: true, role: updated.role });
  } catch {
    next(badRequest("Unable to update role"));
  }
});

adminRouter.get("/audit/logs", async (_req, res) => {
  const items = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { id: true, createdAt: true, action: true, actorUserId: true, targetType: true, targetId: true, metadata: true }
  });
  res.json({ items });
});

