"use server";

import { checkBotId } from "botid/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { sendGraphMail, type GraphMailConfig } from "@/lib/graph-mail";
import { projectTypes, site, type ProjectType } from "@/content/site";

export type ConsultationFormValues = {
  fullName: string;
  email: string;
  phone: string;
  projectType: ProjectType | "";
  details: string;
  website: string; // honeypot, must stay empty
};

export type ConsultationFieldErrors = Partial<
  Record<keyof ConsultationFormValues | "form", string>
>;

export type ConsultationActionState = {
  status: "idle" | "error";
  message: string;
  fieldErrors: ConsultationFieldErrors;
  values: ConsultationFormValues;
};

const allowedProjectTypes = projectTypes.map((type) => type.value);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const lastSubmissionByKey = new Map<string, number>();

function valueFrom(formData: FormData, key: keyof ConsultationFormValues) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function readValues(formData: FormData): ConsultationFormValues {
  const projectType = valueFrom(formData, "projectType");

  return {
    fullName: valueFrom(formData, "fullName"),
    email: valueFrom(formData, "email"),
    phone: valueFrom(formData, "phone"),
    projectType: allowedProjectTypes.includes(projectType as ProjectType)
      ? (projectType as ProjectType)
      : "",
    details: valueFrom(formData, "details"),
    website: valueFrom(formData, "website"),
  };
}

function validateValues(values: ConsultationFormValues) {
  const fieldErrors: ConsultationFieldErrors = {};

  if (!values.fullName) {
    fieldErrors.fullName = "Enter your name.";
  }

  if (!values.email) {
    fieldErrors.email = "Enter your email address.";
  } else if (!emailPattern.test(values.email)) {
    fieldErrors.email = "Enter a valid email address.";
  }

  if (!values.projectType) {
    fieldErrors.projectType = "Pick the kind of project.";
  }

  if (!values.details) {
    fieldErrors.details = "Tell us a little about the project.";
  } else if (values.details.length > 1600) {
    fieldErrors.details = "Keep the details under 1,600 characters.";
  }

  return fieldErrors;
}

type EnvConfig =
  | { ok: true; mail: GraphMailConfig; leadNotificationTo: string }
  | { ok: false; error: string };

function getEnvConfig(): EnvConfig {
  const tenantId = process.env.AZURE_TENANT_ID?.trim();
  const clientId = process.env.AZURE_CLIENT_ID?.trim();
  const clientSecret = process.env.AZURE_CLIENT_SECRET?.trim();
  const senderMailbox = process.env.MAIL_SENDER?.trim();
  const fromAddress = process.env.MAIL_FROM?.trim() || undefined;
  const leadNotificationTo = process.env.LEAD_NOTIFICATION_TO?.trim();

  if (
    !tenantId ||
    !clientId ||
    !clientSecret ||
    !senderMailbox ||
    !leadNotificationTo
  ) {
    return {
      ok: false,
      error: `The form is not set up to send yet. Email ${site.email} instead.`,
    };
  }

  return {
    ok: true,
    mail: { tenantId, clientId, clientSecret, senderMailbox, fromAddress },
    leadNotificationTo,
  };
}

function isRateLimited(keys: string[]) {
  const now = Date.now();
  const limited = keys.some((key) => {
    const previousSubmission = lastSubmissionByKey.get(key);
    return previousSubmission !== undefined && now - previousSubmission < 30_000;
  });

  for (const key of keys) {
    lastSubmissionByKey.set(key, now);
  }

  return limited;
}

// Spam signals. A match is dropped silently: the sender still lands on
// /thank-you, so bots get no feedback, but no email goes out.
const blockedPhoneDigits = new Set(["12025551094", "2025551094"]);
const blockedLinkHosts = [
  "share.google",
  "goo.gl",
  "bit.ly",
  "tinyurl.com",
  "t.co",
  "t.me",
  "rebrand.ly",
  "cutt.ly",
  "is.gd",
  "ow.ly",
];
const urlPattern = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;

function linkHost(url: string) {
  try {
    const withScheme = url.startsWith("www.") ? `https://${url}` : url;
    return new URL(withScheme).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function spamReason(values: ConsultationFormValues): string | null {
  if (values.website) {
    return "honeypot";
  }

  const phoneDigits = values.phone.replace(/\D/g, "");
  if (phoneDigits && blockedPhoneDigits.has(phoneDigits)) {
    return "blocked phone";
  }

  const links = values.details.match(urlPattern) ?? [];
  const hosts = links.map(linkHost);

  if (
    hosts.some((host) =>
      blockedLinkHosts.some(
        (blocked) => host === blocked || host.endsWith(`.${blocked}`),
      ),
    )
  ) {
    return "blocked link host";
  }

  if (links.length > 0) {
    const wordsWithoutLinks = values.details
      .replace(urlPattern, " ")
      .split(/\s+/)
      .filter((word) => /[a-z]/i.test(word));

    if (wordsWithoutLinks.length < 4) {
      return "link with almost no text";
    }
  }

  if (/https?:\/\/|www\./i.test(values.fullName)) {
    return "link in name";
  }

  return null;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function buildLeadEmail(values: ConsultationFormValues) {
  const phone = values.phone || "Not provided";
  const submittedAt = new Date().toISOString();

  const rows = [
    ["Name", values.fullName],
    ["Email", values.email],
    ["Phone", phone],
    ["Project type", values.projectType],
    ["Submitted", submittedAt],
  ];

  const htmlRows = rows
    .map(
      ([label, value]) =>
        `<tr><th align="left" style="padding:6px 12px 6px 0">${escapeHtml(
          label,
        )}</th><td style="padding:6px 0">${escapeHtml(value)}</td></tr>`,
    )
    .join("");

  return `
    <h1>New project request</h1>
    <table>${htmlRows}</table>
    <h2>Details</h2>
    <p>${escapeHtml(values.details).replaceAll("\n", "<br>")}</p>
  `;
}

// The auto-reply goes to whatever address was typed into the form, so it
// must never repeat anything the sender wrote. Otherwise spammers use the
// form to send their links to other people from our domain.
function buildAutoReplyEmail(values: ConsultationFormValues) {
  return `
    <p>Hi,</p>
    <p>Thanks for getting in touch with ${escapeHtml(site.name)}. We have your note and will reply within one business day.</p>
    <p><strong>Project type:</strong> ${escapeHtml(values.projectType)}</p>
    <p>If you did not fill in our contact form, you can ignore this email.</p>
    <p>${escapeHtml(site.owner.name)}<br>${escapeHtml(site.legalName)}</p>
  `;
}

function errorState(
  values: ConsultationFormValues,
  message: string,
  fieldErrors: ConsultationFieldErrors = {},
): ConsultationActionState {
  return {
    status: "error",
    message,
    fieldErrors,
    values,
  };
}

export async function submitConsultationRequest(
  _previousState: ConsultationActionState,
  formData: FormData,
): Promise<ConsultationActionState> {
  const values = readValues(formData);
  const fieldErrors = validateValues(values);

  if (Object.keys(fieldErrors).length > 0) {
    return errorState(
      values,
      "Please fix the highlighted fields and send again.",
      fieldErrors,
    );
  }

  const verification = await checkBotId();
  const reason = verification.isBot ? "botid" : spamReason(values);
  if (reason) {
    console.warn("Consultation form: dropped as spam", {
      reason,
      email: values.email,
      phone: values.phone,
    });
    redirect("/thank-you");
  }

  const requestHeaders = await headers();
  const ip =
    requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    requestHeaders.get("x-real-ip")?.trim() ||
    "";
  const rateLimitKeys = [`email:${values.email.toLowerCase()}`];
  if (ip) {
    rateLimitKeys.push(`ip:${ip}`);
  }

  if (isRateLimited(rateLimitKeys)) {
    return errorState(values, "Please wait a moment before sending again.", {
      form: "Please wait a moment before sending again.",
    });
  }

  const envConfig = getEnvConfig();

  if (!envConfig.ok) {
    return errorState(values, envConfig.error, { form: envConfig.error });
  }

  try {
    await sendGraphMail(envConfig.mail, {
      to: envConfig.leadNotificationTo,
      replyTo: values.email,
      subject: `New ${site.name} lead: ${values.projectType}`,
      html: buildLeadEmail(values),
    });

    await sendGraphMail(envConfig.mail, {
      to: values.email,
      subject: `We got your note (${site.name})`,
      html: buildAutoReplyEmail(values),
    });
  } catch (error) {
    console.error("Consultation email delivery failed", error);

    return errorState(
      values,
      `We could not send the form. Please try again or email ${site.email}.`,
      {
        form: `We could not send the form. Please try again or email ${site.email}.`,
      },
    );
  }

  redirect("/thank-you");
}
