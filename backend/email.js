const nodemailer = require("nodemailer");
const { HttpError } = require("./errors");

function hasSmtpConfig() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
}

async function deliverVerificationCode(email, code) {
  if (!hasSmtpConfig()) {
    if (process.env.NODE_ENV === "production") {
      throw new HttpError(503, "Email delivery is not configured.");
    }
    return false;
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
      : undefined
  });

  await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to: email,
    subject: "Your CampusHiram verification code",
    text: `Your CampusHiram verification code is ${code}. It expires in 10 minutes.`
  });
  return true;
}

module.exports = { deliverVerificationCode, hasSmtpConfig };
