import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import { prisma } from '../prisma.js';
import { issueToken } from '../middleware/auth.js';
import { sendPasswordResetEmail, sendVerificationCode } from '../services/email.js';

const router = Router();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_TTL_MS = 10 * 60 * 1000;
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const emailSchema = z.string().email();
const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must include at least one special character');

function normalizeEmail(email = '') {
  return String(email).trim().toLowerCase();
}

function hashOtp(code) {
  return createHash('sha256').update(code).digest('hex');
}

function generateOtp() {
  return String(randomInt(100000, 1000000));
}

async function getAuthUserByEmail(email) {
  const rows = await prisma.$queryRaw`
    SELECT
      "id",
      "email",
      "name",
      "monthlyLimit",
      "passwordHash",
      "emailVerified",
      "emailVerificationCode",
      "emailVerificationExpiry"
    FROM "User"
    WHERE "email" = ${email}
    LIMIT 1
  `;
  return rows?.[0] || null;
}

async function verifyGoogleCredential(credential) {
  if (!process.env.GOOGLE_CLIENT_ID) {
    throw new Error('GOOGLE_CLIENT_ID is not configured');
  }

  const ticket = await googleClient.verifyIdToken({
    idToken: credential,
    audience: process.env.GOOGLE_CLIENT_ID
  });
  return ticket.getPayload();
}

router.post('/signup', async (req, res) => {
  try {
    const { email, password, name } = req.body || {};
    const normalizedEmail = normalizeEmail(email);

    if (!normalizedEmail || !password || !name) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    if (!emailSchema.safeParse(normalizedEmail).success) {
      return res.status(400).json({ error: 'Invalid email format' });
    }
    const passwordValidation = passwordSchema.safeParse(password);
    if (!passwordValidation.success) {
      return res.status(400).json({ error: passwordValidation.error.issues[0]?.message || 'Invalid password' });
    }

    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      return res.status(409).json({ error: 'Email already in use' });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const otp = generateOtp();
    const otpHash = hashOtp(otp);
    const otpExpiry = new Date(Date.now() + OTP_TTL_MS);
    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        name: String(name).trim()
      }
    });
    await prisma.$executeRaw`
      UPDATE "User"
      SET
        "emailVerified" = ${false},
        "emailVerificationCode" = ${otpHash},
        "emailVerificationExpiry" = ${otpExpiry}
      WHERE "id" = ${user.id}
    `;
    const emailMeta = await sendVerificationCode(user.email, otp);
    return res.status(201).json({
      message: 'Signup successful. Please verify your email.',
      requiresVerification: true,
      ...(emailMeta?.previewUrl ? { emailPreviewUrl: emailMeta.previewUrl } : {}),
      ...(emailMeta?.otpCode && process.env.NODE_ENV !== 'production' ? { testOtp: emailMeta.otpCode } : {})
    });
  } catch (error) {
    console.error('Signup error:', error);
    return res.status(500).json({ error: error.message || 'Signup failed' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const normalizedEmail = normalizeEmail(email);

    if (!normalizedEmail || !password) {
      return res.status(400).json({ error: 'Missing email or password' });
    }
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return res.status(400).json({ error: 'Invalid email format' });
    }

    const user = await getAuthUserByEmail(normalizedEmail);
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    if (!user.emailVerified) {
      return res.status(403).json({ error: 'Email not verified. Verify OTP before login.' });
    }
    const token = issueToken(user.id);
    return res.json({
      token,
      user: { id: user.id, email: user.email, name: user.name, monthlyLimit: user.monthlyLimit }
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: error.message || 'Login failed' });
  }
});

router.post('/verify-email', async (req, res) => {
  try {
    const { email, code } = req.body || {};
    const normalizedEmail = normalizeEmail(email);
    const normalizedCode = String(code || '').trim();

    if (!normalizedEmail || !normalizedCode) {
      return res.status(400).json({ error: 'Missing email or code' });
    }
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return res.status(400).json({ error: 'Invalid email format' });
    }
    if (!/^\d{6}$/.test(normalizedCode)) {
      return res.status(400).json({ error: 'OTP must be 6 digits' });
    }

    const user = await getAuthUserByEmail(normalizedEmail);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    if (user.emailVerified) {
      const token = issueToken(user.id);
      return res.json({
        message: 'Email already verified',
        token,
        user: { id: user.id, email: user.email, name: user.name, monthlyLimit: user.monthlyLimit }
      });
    }

    if (!user.emailVerificationCode || !user.emailVerificationExpiry) {
      return res.status(400).json({ error: 'No OTP found. Please resend OTP.' });
    }
    if (new Date(user.emailVerificationExpiry).getTime() < Date.now()) {
      return res.status(400).json({ error: 'OTP expired. Please resend OTP.' });
    }
    if (hashOtp(normalizedCode) !== user.emailVerificationCode) {
      return res.status(400).json({ error: 'Invalid OTP' });
    }

    await prisma.$executeRaw`
      UPDATE "User"
      SET
        "emailVerified" = ${true},
        "emailVerificationCode" = ${null},
        "emailVerificationExpiry" = ${null}
      WHERE "id" = ${user.id}
    `;

    const token = issueToken(user.id);
    return res.json({
      message: 'Email verified successfully',
      token,
      user: { id: user.id, email: user.email, name: user.name, monthlyLimit: user.monthlyLimit }
    });
  } catch (error) {
    console.error('Verify email error:', error);
    return res.status(500).json({ error: error.message || 'Email verification failed' });
  }
});

router.post('/resend-verification', async (req, res) => {
  try {
    const { email } = req.body || {};
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) {
      return res.status(400).json({ error: 'Missing email' });
    }
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return res.status(400).json({ error: 'Invalid email format' });
    }

    const user = await getAuthUserByEmail(normalizedEmail);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    if (user.emailVerified) {
      return res.status(400).json({ error: 'Email already verified' });
    }

    const otp = generateOtp();
    const otpHash = hashOtp(otp);
    const otpExpiry = new Date(Date.now() + OTP_TTL_MS);
    await prisma.$executeRaw`
      UPDATE "User"
      SET
        "emailVerificationCode" = ${otpHash},
        "emailVerificationExpiry" = ${otpExpiry}
      WHERE "id" = ${user.id}
    `;
    const emailMeta = await sendVerificationCode(user.email, otp);
    return res.json({
      message: 'OTP sent successfully',
      ...(emailMeta?.previewUrl ? { emailPreviewUrl: emailMeta.previewUrl } : {}),
      ...(emailMeta?.otpCode && process.env.NODE_ENV !== 'production' ? { testOtp: emailMeta.otpCode } : {})
    });
  } catch (error) {
    console.error('Resend OTP error:', error);
    return res.status(500).json({ error: error.message || 'Resend OTP failed' });
  }
});

router.post('/google', async (req, res) => {
  try {
    const { credential } = req.body || {};
    if (!credential || typeof credential !== 'string') {
      return res.status(400).json({ error: 'Missing Google credential' });
    }

    const payload = await verifyGoogleCredential(credential);
    const email = normalizeEmail(payload?.email);
    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Google account email is invalid' });
    }
    if (!payload?.email_verified) {
      return res.status(400).json({ error: 'Google email is not verified' });
    }

    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      const fallbackPassword = randomBytes(32).toString('hex');
      const passwordHash = await bcrypt.hash(fallbackPassword, 10);
      user = await prisma.user.create({
        data: {
          email,
          passwordHash,
          name: String(payload?.name || email.split('@')[0]).trim()
        }
      });
    }

    await prisma.$executeRaw`
      UPDATE "User"
      SET
        "emailVerified" = ${true},
        "emailVerificationCode" = ${null},
        "emailVerificationExpiry" = ${null}
      WHERE "id" = ${user.id}
    `;

    const token = issueToken(user.id);
    return res.json({
      token,
      user: { id: user.id, email: user.email, name: user.name, monthlyLimit: user.monthlyLimit }
    });
  } catch (error) {
    console.error('Google auth error:', error);
    return res.status(401).json({ error: 'Google sign-in failed' });
  }
});

router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body || {};
    const normalizedEmail = normalizeEmail(email);

    if (!normalizedEmail || !emailSchema.safeParse(normalizedEmail).success) {
      return res.status(400).json({ error: 'Invalid email format' });
    }

    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (user) {
      const token = randomBytes(32).toString('hex');
      const expiry = new Date(Date.now() + 60 * 60 * 1000);
      await prisma.user.update({
        where: { id: user.id },
        data: { resetToken: token, resetTokenExpiry: expiry }
      });

      const frontendBaseUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '');
      const resetLink = `${frontendBaseUrl}/reset-password/${token}`;
      const emailMeta = await sendPasswordResetEmail(user.email, resetLink);
      return res.json({
        message: 'If this email exists, a reset link has been sent.',
        ...(emailMeta?.previewUrl ? { resetPreviewUrl: emailMeta.previewUrl } : {}),
        ...(emailMeta?.resetLink && process.env.NODE_ENV !== 'production' ? { testResetLink: emailMeta.resetLink } : {})
      });
    }

    return res.json({ message: 'If this email exists, a reset link has been sent.' });
  } catch (error) {
    console.error('Forgot password error:', error);
    return res.status(500).json({ error: error.message || 'Forgot password failed' });
  }
});

router.post('/reset-password', async (req, res) => {
  try {
    const { token, newPassword } = req.body || {};
    const normalizedToken = String(token || '').trim();
    const passwordValidation = passwordSchema.safeParse(newPassword);

    if (!normalizedToken) {
      return res.status(400).json({ error: 'Missing token' });
    }
    if (!passwordValidation.success) {
      return res.status(400).json({ error: passwordValidation.error.issues[0]?.message || 'Invalid password' });
    }

    const user = await prisma.user.findFirst({
      where: {
        resetToken: normalizedToken,
        resetTokenExpiry: { gt: new Date() }
      }
    });

    if (!user) {
      return res.status(400).json({ error: 'Invalid or expired reset token' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        resetToken: null,
        resetTokenExpiry: null
      }
    });

    return res.json({ message: 'Password reset successful' });
  } catch (error) {
    console.error('Reset password error:', error);
    return res.status(500).json({ error: error.message || 'Reset password failed' });
  }
});

export default router;



