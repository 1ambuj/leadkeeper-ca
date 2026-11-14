import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { asyncHandler } from '../../middleware/asyncHandler';
import { requireAuth } from '../../middleware/requireAuth';
import { validate } from '../../middleware/validate';
import {
  ACCESS_COOKIE_NAME,
  accessCookieOptions,
  clearAccessCookieOptions,
} from '../../lib/sessionToken';
import { getSessionUser, loginWithPassword } from './auth.service';
import { revokeSessionByRawToken } from './sessions.service';

const loginSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts from this IP. Try again later.' },
});

export const authRouter = Router();

authRouter.post(
  '/login',
  loginRateLimit,
  validate(loginSchema, 'body'),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as z.infer<typeof loginSchema>;
    const { user, token } = await loginWithPassword(email, password, {
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.cookie(ACCESS_COOKIE_NAME, token, accessCookieOptions());
    res.json({ user });
  })
);

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const token = req.cookies?.[ACCESS_COOKIE_NAME];
    if (typeof token === 'string' && token) {
      await revokeSessionByRawToken(token);
    }
    res.clearCookie(ACCESS_COOKIE_NAME, clearAccessCookieOptions());
    res.json({ ok: true });
  })
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await getSessionUser(req.user!.id);
    res.json({ user });
  })
);
