import nodemailer from 'nodemailer';

let transporter;
let senderEmail;
let usingTestTransport = false;

async function createTransporter() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || user;

  if (host && user && pass) {
    usingTestTransport = false;
    senderEmail = from;
    return nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass }
    });
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('SMTP is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS.');
  }

  const testAccount = await nodemailer.createTestAccount();
  usingTestTransport = true;
  senderEmail = from || testAccount.user;
  // eslint-disable-next-line no-console
  console.warn('SMTP config missing. Using Ethereal test mailbox for OTP emails.');
  return nodemailer.createTransport({
    host: 'smtp.ethereal.email',
    port: 587,
    secure: false,
    auth: {
      user: testAccount.user,
      pass: testAccount.pass
    }
  });
}

async function getTransporter() {
  if (!transporter) {
    transporter = await createTransporter();
  }
  return transporter;
}

export async function sendVerificationCode(email, code) {
  try {
    const mailer = await getTransporter();
    const info = await mailer.sendMail({
      from: senderEmail,
      to: email,
      subject: 'Your OTP verification code',
      text: `Your OTP code is ${code}. It will expire in 10 minutes.`,
      html: `<p>Your OTP code is <strong>${code}</strong>.</p><p>It will expire in 10 minutes.</p>`
    });

    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      // eslint-disable-next-line no-console
      console.log(`OTP email preview URL: ${previewUrl}`);
    }
    return {
      delivery: usingTestTransport ? 'ethereal' : 'smtp',
      previewUrl: previewUrl || null
    };
  } catch (error) {
    if (process.env.NODE_ENV === 'production') {
      throw error;
    }
    // eslint-disable-next-line no-console
    console.warn(`Email send failed for ${email}. OTP fallback code: ${code}`);
    return {
      delivery: 'fallback',
      otpCode: code
    };
  }
}

export async function sendPasswordResetEmail(email, resetLink) {
  try {
    const mailer = await getTransporter();
    const info = await mailer.sendMail({
      from: senderEmail,
      to: email,
      subject: 'Reset your password',
      text: `Use this link to reset your password: ${resetLink}\nThis link expires in 1 hour.`
    });

    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      // eslint-disable-next-line no-console
      console.log(`Password reset email preview URL: ${previewUrl}`);
    }
    return {
      delivery: usingTestTransport ? 'ethereal' : 'smtp',
      previewUrl: previewUrl || null
    };
  } catch (error) {
    if (process.env.NODE_ENV === 'production') {
      throw error;
    }
    // eslint-disable-next-line no-console
    console.warn(`Password reset email failed for ${email}. Reset link fallback: ${resetLink}`);
    return {
      delivery: 'fallback',
      resetLink
    };
  }
}
