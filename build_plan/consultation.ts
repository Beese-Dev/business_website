"use server";

import { redirect } from "next/navigation";
import { createTransport } from "nodemailer";

export interface ConsultationState {
  error?: string;
  fieldErrors?: {
    name?: string;
    email?: string;
    phone?: string;
    companySize?: string;
    details?: string;
  };
}

const submissionGuard = new Map<string, number>();
const SUBMISSION_WINDOW_MS = 60000;
const MAX_SUBMISSIONS_PER_WINDOW = 3;

function validateEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

export async function submitConsultationRequest(
  prevState: ConsultationState,
  formData: FormData,
): Promise<ConsultationState> {
  // Basic submission guard
  const ip = "global"; // Replace with actual IP if available
  const now = Date.now();
  const submissionCount = submissionGuard.get(ip) ?? 0;

  if (submissionCount >= MAX_SUBMISSIONS_PER_WINDOW) {
    return { error: "Too many submissions. Please try again in a minute." };
  }
  submissionGuard.set(ip, submissionCount + 1);
  setTimeout(
    () => submissionGuard.delete(ip),
    SUBMISSION_WINDOW_MS,
  );

  // Honeypot field
  if (formData.get("subject")) {
    return { error: "Invalid submission." };
  }

  // Field validation
  const name = formData.get("name") as string;
  const email = formData.get("email") as string;
  const phone = formData.get("phone") as string;
  const companySize = formData.get("companySize") as string;
  const details = formData.get("details") as string;
  const fieldErrors: ConsultationState["fieldErrors"] = {};

  if (!name) fieldErrors.name = "Name is required.";
  if (!email || !validateEmail(email))
    fieldErrors.email = "A valid email is required.";
  if (!details) fieldErrors.details = "Project details are required.";

  if (Object.keys(fieldErrors).length > 0) {
    return { fieldErrors };
  }

  // Environment variable check
  const {
    OFFICE365_EMAIL,
    OFFICE365_APP_PASSWORD,
    LEAD_NOTIFICATION_TO,
    NEXT_PUBLIC_SITE_URL,
  } = process.env;

  if (
    !OFFICE365_EMAIL ||
    !OFFICE365_APP_PASSWORD ||
    !LEAD_NOTIFICATION_TO
  ) {
    console.error("Missing required email environment variables.");
    return {
      error:
        "The server is not configured to send email. Please contact us directly.",
    };
  }

  // Email sending
  const transporter = createTransport({
    host: "smtp.office365.com",
    port: 587,
    secure: false,
    auth: {
      user: OFFICE365_EMAIL,
      pass: OFFICE365_APP_PASSWORD,
    },
  });

  const leadText = `
New consultation request from ${NEXT_PUBLIC_SITE_URL}:

Name: ${name}
Email: ${email}
Phone: ${phone || "Not provided"}
Company Size: ${companySize || "Not provided"}

Details:
${details}
  `;

  const autoReplyText = `
Thank you for contacting CCB Tech.

We have received your request and will get back to you as soon as possible.

This is an automated reply.

${NEXT_PUBLIC_SITE_URL}
  `;

  try {
    await transporter.sendMail({
      from: `CCB Tech Leads <${OFFICE365_EMAIL}>`,
      to: LEAD_NOTIFICATION_TO,
      subject: `New Lead from ${name}`,
      text: leadText,
    });

    await transporter.sendMail({
      from: `CCB Tech <${OFFICE365_EMAIL}>`,
      to: email,
      subject: "Thank you for your request",
      text: autoReplyText,
    });
  } catch (err) {
    console.error("SMTP Error:", err);
    return { error: "Could not send email. Please try again later." };
  }

  redirect("/thank-you");
}