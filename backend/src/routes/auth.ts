import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma";
import { validate } from "../middleware/validate";
import { loginLimiter } from "../rateLimits";
import { badRequest, unauthorized } from "../errors";
import { hashPassword, verifyPassword } from "../auth/password";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "../auth/jwt";
import { env } from "../env";
import { audit } from "../audit";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";

export const authRouter = Router();

const SignupBody = z.object({
  username: z.string().min(3).max(100),
  password: z.string().min(8).max(200)
});

const LoginBody = z.object({
  username: z.string().min(1).max(100),
  password: z.string().min(1).max(200)
});

const RefreshBody = z.object({
  refreshToken: z.string().optional()
});

function sha256(data: string) {
  return createHash("sha256").update(data).digest("hex");
}

authRouter.post("/signup", validate({ body: SignupBody }), async (req, res, next) => {
  try {
    const { username, password } = req.body as z.infer<typeof SignupBody>;

    const passwordHash = await hashPassword(password);

    const user = await prisma.user
      .create({
        data: {
          username,
          passwordHash,
          role: "STUDENT",
          isActive: true
        }
      })
      .catch((e: any) => {
        // Prisma unique constraint
        if (e?.code === "P2002") return null;
        throw e;
      });

    await audit(req, "AUTH_SIGNUP", {
      actorUserId: user?.id ?? null,
      targetType: "User",
      targetId: user?.id ?? null,
      metadata: { username, success: Boolean(user) }
    });

    if (!user) return next(badRequest("Username already exists"));

    return res.status(201).json({ ok: true });
  } catch (e) {
    next(e);
  }
});

authRouter.post("/login", loginLimiter, validate({ body: LoginBody }), async (req, res, next) => {
  try {
    const { username, password } = req.body as z.infer<typeof LoginBody>;

    const user = await prisma.user.findUnique({ where: { username } });
    const ok = user && user.isActive ? await verifyPassword(user.passwordHash, password) : false;

    await audit(req, "AUTH_LOGIN_ATTEMPT", {
      actorUserId: user?.id ?? null,
      targetType: "User",
      targetId: user?.id,
      metadata: { username, success: ok }
    });

    if (!ok || !user) return next(unauthorized("Invalid credentials"));

    const accessToken = signAccessToken({ sub: user.id, role: user.role, username: user.username });

    const jti = randomUUID().replaceAll("-", "");
    const refreshToken = signRefreshToken({ sub: user.id, jti });
    const tokenHash = sha256(refreshToken);

    const csrfToken = randomUUID().replaceAll("-", "");

    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        jti,
        tokenHash,
        expiresAt: new Date(Date.now() + env.JWT_REFRESH_TTL_SECONDS * 1000)
      }
    });

    res.cookie(env.REFRESH_COOKIE_NAME, refreshToken, {
      httpOnly: true,
      secure: env.REFRESH_COOKIE_SECURE,
      sameSite: env.REFRESH_COOKIE_SAMESITE,
      path: "/api/v1/auth",
      maxAge: env.JWT_REFRESH_TTL_SECONDS * 1000
    });

    // Double-submit CSRF token for cookie-based refresh/logout endpoints
    res.cookie(env.CSRF_COOKIE_NAME, csrfToken, {
      httpOnly: false,
      secure: env.REFRESH_COOKIE_SECURE,
      sameSite: env.REFRESH_COOKIE_SAMESITE,
      path: "/api/v1/auth",
      maxAge: env.JWT_REFRESH_TTL_SECONDS * 1000
    });

    return res.json({
      accessToken,
      user: { id: user.id, username: user.username, role: user.role }
    });
  } catch (e) {
    next(e);
  }
});

authRouter.post("/refresh", validate({ body: RefreshBody }), async (req, res, next) => {
  try {
    const csrfCookie = req.cookies?.[env.CSRF_COOKIE_NAME] as string | undefined;
    const csrfHeader = (req.headers["x-csrf-token"] as string | undefined) || "";
    if (!csrfCookie || csrfHeader !== csrfCookie) return next(unauthorized());

    const tokenFromBody = (req.body as z.infer<typeof RefreshBody>).refreshToken;
    const tokenFromCookie = req.cookies?.[env.REFRESH_COOKIE_NAME] as string | undefined;
    const refreshToken = tokenFromBody || tokenFromCookie;
    if (!refreshToken) return next(unauthorized());

    const payload = verifyRefreshToken(refreshToken);
    const tokenHash = sha256(refreshToken);

    const record = await prisma.refreshToken.findUnique({ where: { jti: payload.jti } });
    if (!record || record.revokedAt || record.expiresAt.getTime() < Date.now()) {
      await audit(req, "AUTH_REFRESH_REJECTED", { actorUserId: payload.sub, metadata: { reason: "revoked_or_missing" } });
      return next(unauthorized());
    }

    // constant-time compare stored hash
    const a = Buffer.from(record.tokenHash);
    const b = Buffer.from(tokenHash);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      await audit(req, "AUTH_REFRESH_REJECTED", { actorUserId: payload.sub, metadata: { reason: "hash_mismatch" } });
      return next(unauthorized());
    }

    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || !user.isActive) return next(unauthorized());

    const newJti = randomUUID().replaceAll("-", "");
    const newRefreshToken = signRefreshToken({ sub: user.id, jti: newJti });
    const newHash = sha256(newRefreshToken);

    const created = await prisma.refreshToken.create({
      data: {
        userId: user.id,
        jti: newJti,
        tokenHash: newHash,
        expiresAt: new Date(Date.now() + env.JWT_REFRESH_TTL_SECONDS * 1000)
      }
    });

    await prisma.refreshToken.update({
      where: { id: record.id },
      data: { revokedAt: new Date(), replacedById: created.id }
    });

    const accessToken = signAccessToken({ sub: user.id, role: user.role, username: user.username });

    await audit(req, "AUTH_REFRESH_ROTATED", { actorUserId: user.id, metadata: { oldJti: payload.jti, newJti } });

    res.cookie(env.REFRESH_COOKIE_NAME, newRefreshToken, {
      httpOnly: true,
      secure: env.REFRESH_COOKIE_SECURE,
      sameSite: env.REFRESH_COOKIE_SAMESITE,
      path: "/api/v1/auth",
      maxAge: env.JWT_REFRESH_TTL_SECONDS * 1000
    });

    // rotate CSRF token as well
    const newCsrf = randomUUID().replaceAll("-", "");
    res.cookie(env.CSRF_COOKIE_NAME, newCsrf, {
      httpOnly: false,
      secure: env.REFRESH_COOKIE_SECURE,
      sameSite: env.REFRESH_COOKIE_SAMESITE,
      path: "/api/v1/auth",
      maxAge: env.JWT_REFRESH_TTL_SECONDS * 1000
    });

    return res.json({ accessToken });
  } catch (e) {
    return next(unauthorized());
  }
});

authRouter.post("/logout", async (req, res, next) => {
  try {
    const csrfCookie = req.cookies?.[env.CSRF_COOKIE_NAME] as string | undefined;
    const csrfHeader = (req.headers["x-csrf-token"] as string | undefined) || "";
    if (!csrfCookie || csrfHeader !== csrfCookie) return next(unauthorized());

    const tokenFromCookie = req.cookies?.[env.REFRESH_COOKIE_NAME] as string | undefined;
    if (tokenFromCookie) {
      try {
        const payload = verifyRefreshToken(tokenFromCookie);
        await prisma.refreshToken.updateMany({
          where: { userId: payload.sub, jti: payload.jti, revokedAt: null },
          data: { revokedAt: new Date() }
        });
        await audit(req, "AUTH_LOGOUT", { actorUserId: payload.sub });
      } catch {
        // ignore
      }
    }
    res.clearCookie(env.REFRESH_COOKIE_NAME, { path: "/api/v1/auth" });
    res.clearCookie(env.CSRF_COOKIE_NAME, { path: "/api/v1/auth" });
    return res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

