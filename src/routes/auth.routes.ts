
import { Router, Request, Response, NextFunction } from "express";
import rateLimit from "express-rate-limit";

import * as authController from "../controllers/auth.controller";
import { authenticate } from "../middleware/auth";

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: {
    success: false,
    message: "Too many unsuccessful login attempts. Please try again later.",
  },
});

const registrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 3,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many registration attempts. Please try again later.",
  },
});

const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many password reset attempts. Try again later.",
  },
});

// Public registration is closed in production unless explicitly enabled.
// Existing users can still log in.
function protectPublicRegistration(
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ENABLE_PUBLIC_REGISTRATION !== "true"
  ) {
    return res.status(404).json({
      success: false,
      message: "Registration is currently unavailable.",
    });
  }

  return next();
}

router.post(
  "/register",
  registrationLimiter,
  protectPublicRegistration,
  authController.register,
);

router.post("/login", loginLimiter, authController.login);

router.post("/logout", authController.logout);

router.get("/me", authenticate, authController.me);

router.post(
  "/change-password",
  authenticate,
  authController.changePassword,
);

router.post(
  "/forgot-password",
  passwordResetLimiter,
  authController.forgotPassword,
);

router.post(
  "/reset-password",
  passwordResetLimiter,
  authController.resetPassword,
);

export default router;
