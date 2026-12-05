"use client";

import { useActionState, useEffect, useRef } from "react";
import { submitConsultationRequest } from "@/app/actions/consultation";
import type { ConsultationState } from "@/app/actions/consultation";

const initialState: ConsultationState = {};

export function ConsultationForm() {
  const [state, formAction, isPending] = useActionState(
    submitConsultationRequest,
    initialState,
  );
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.error || (state.fieldErrors && Object.keys(state.fieldErrors).length > 0)) {
      // Don't reset on server error, so user can correct input
    } else if (!isPending) {
      // Reset on successful submission (after redirect) or initial load
      formRef.current?.reset();
    }
  }, [state, isPending]);

  return (
    <form ref={formRef} action={formAction} className="grid gap-6">
      {state.error && (
        <div className="rounded-md border border-red-400 bg-red-50 p-4 text-sm text-red-700">
          <p className="font-bold">An error occurred</p>
          <p>{state.error}</p>
        </div>
      )}

      {/* Honeypot field */}
      <div className="hidden">
        <label htmlFor="subject">Subject</label>
        <input type="text" id="subject" name="subject" tabIndex={-1} />
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="name" className="block text-sm font-medium text-brand-dark">
            Full Name
          </label>
          <input
            type="text"
            id="name"
            name="name"
            required
            className="mt-1 block w-full border-border bg-surface px-3 py-2 shadow-sm focus:border-brand-accent focus:ring-brand-accent"
            aria-describedby={state.fieldErrors?.name ? "name-error" : undefined}
          />
          {state.fieldErrors?.name && (
            <p id="name-error" className="mt-1 text-sm text-red-600">
              {state.fieldErrors.name}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-brand-dark">
            Email Address
          </label>
          <input
            type="email"
            id="email"
            name="email"
            required
            className="mt-1 block w-full border-border bg-surface px-3 py-2 shadow-sm focus:border-brand-accent focus:ring-brand-accent"
            aria-describedby={state.fieldErrors?.email ? "email-error" : undefined}
          />
          {state.fieldErrors?.email && (
            <p id="email-error" className="mt-1 text-sm text-red-600">
              {state.fieldErrors.email}
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="phone" className="block text-sm font-medium text-brand-dark">
            Phone Number <span className="text-muted">(Optional)</span>
          </label>
          <input
            type="tel"
            id="phone"
            name="phone"
            className="mt-1 block w-full border-border bg-surface px-3 py-2 shadow-sm focus:border-brand-accent focus:ring-brand-accent"
          />
        </div>
        <div>
          <label htmlFor="companySize" className="block text-sm font-medium text-brand-dark">
            Company Size <span className="text-muted">(Optional)</span>
          </label>
          <input
            type="text"
            id="companySize"
            name="companySize"
            className="mt-1 block w-full border-border bg-surface px-3 py-2 shadow-sm focus:border-brand-accent focus:ring-brand-accent"
          />
        </div>
      </div>

      <div>
        <label htmlFor="details" className="block text-sm font-medium text-brand-dark">
          Tell us what needs built, connected, or installed
        </label>
        <textarea
          id="details"
          name="details"
          rows={5}
          required
          className="mt-1 block w-full border-border bg-surface px-3 py-2 shadow-sm focus:border-brand-accent focus:ring-brand-accent"
          aria-describedby={state.fieldErrors?.details ? "details-error" : undefined}
        ></textarea>
        {state.fieldErrors?.details && (
          <p id="details-error" className="mt-1 text-sm text-red-600">
            {state.fieldErrors.details}
          </p>
        )}
      </div>

      <div>
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex h-12 w-full items-center justify-center bg-brand-primary px-6 text-sm font-bold text-brand-light shadow-sm transition-colors hover:bg-brand-dark focus:outline-none focus:ring-2 focus:ring-brand-accent focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
        >
          {isPending ? "Submitting..." : "Submit Request"}
        </button>
      </div>
    </form>
  );
}