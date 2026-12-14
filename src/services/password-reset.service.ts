
import { createHash, randomBytes } from "crypto";
import prisma from "../utils/prisma";
import { AppError } from "../middleware/errorHandler";
import { hashPassword } from "../utils/auth";

const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

async function sendResetEmail(
  email: string,
  resetUrl: string
): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;

  if (!apiKey || !from) {
    throw new Error(
      "Email service is not configured. Set RESEND_API_KEY and EMAIL_FROM."
    );
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject: "Reset your BillMint password",
      html: `
        <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172033">
          <h2>Reset your BillMint password</h2>
          <p>We received a request to reset your BillMint account password.</p>
          <p>
            <a href="${resetUrl}"
              style="display:inline-block;padding:12px 20px;background:#2563eb;color:white;text-decoration:none;border-radius:8px">
              Reset Password
            </a>
          </p>
          <p>This link expires in 30 minutes and can only be used once.</p>
          <p>If you did not request this, ignore this email.</p>
        </div>
      `,
      text: `Reset your BillMint password: ${resetUrl}

This link expires in 30 minutes and can only be used once.

If you did not request this, ignore this email.`,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      `Email provider returned ${response.status}: ${detail}`
    );
  }
}

export async function requestPasswordReset(
  emailInput: string
): Promise<void> {
  const email = emailInput.trim().toLowerCase();

  const user = await prisma.user.findFirst({
    where: {
      email,
      deletedAt: null,
      status: "ACTIVE",
    },
    select: {
      id: true,
      email: true,
    },
  });

  // Do not disclose whether an account exists.
  if (!user?.email) return;

  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = sha256(rawToken);

  const expiresAt = new Date(
    Date.now() + RESET_TOKEN_TTL_MS
  );

  await prisma.$transaction([
    prisma.passwordResetToken.deleteMany({
      where: {
        userId: user.id,
        usedAt: null,
      },
    }),
    prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    }),
  ]);

  const frontendUrl = (
    process.env.FRONTEND_URL || "http://localhost:3000"
  ).replace(/\/+$/, "");

  const resetUrl =
    `${frontendUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

  try {
    await sendResetEmail(user.email, resetUrl);
  } catch (error) {
    console.error(
      "[PASSWORD_RESET] Email delivery failed:",
      error
    );

    await prisma.passwordResetToken.deleteMany({
      where: { tokenHash },
    }).catch(() => undefined);
  }
}

export async function resetPassword(
  token: string,
  newPassword: string
): Promise<void> {
  const tokenHash = sha256(token);
  const now = new Date();

  const passwordHash = await hashPassword(newPassword);

  await prisma.$transaction(async (tx) => {
    const resetRecord =
      await tx.passwordResetToken.findUnique({
        where: { tokenHash },
        select: {
          id: true,
          userId: true,
          expiresAt: true,
          usedAt: true,
        },
      });

    if (
      !resetRecord ||
      resetRecord.usedAt ||
      resetRecord.expiresAt <= now
    ) {
      throw new AppError(
        "This password reset link is invalid or has expired. Request a new one.",
        400
      );
    }

    // Atomically claim the token so it cannot be reused.
    const claimed = await tx.passwordResetToken.updateMany({
      where: {
        id: resetRecord.id,
        usedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now },
    });

    if (claimed.count !== 1) {
      throw new AppError(
        "This password reset link is invalid or has expired. Request a new one.",
        400
      );
    }

    await tx.user.update({
      where: { id: resetRecord.userId },
      data: {
        passwordHash,
        authVersion: { increment: 1 },
        failedLogins: 0,
        lockedUntil: null,
      },
    });

    // Invalidate all other outstanding reset links.
    await tx.passwordResetToken.deleteMany({
      where: {
        userId: resetRecord.userId,
        id: { not: resetRecord.id },
      },
    });
  });
}
