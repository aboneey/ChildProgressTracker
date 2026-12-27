"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { pairingKey, type Pairing } from "@/server/children/eligibility";
import { saveSettings, type SettingsFormState } from "@/server/children/settings-actions";

// An enrolled service. Only enrolled services are shown on this screen; enrolments are set on the proforma.
export type SettingsService = {
  id: string;
  name: string;
  active: boolean;
  /** Therapists who may be chosen for this service: active and qualified in the child's branch, or already paired. */
  therapists: { id: string; name: string; active: boolean }[];
};

// The number of enrolled services that have a therapist. Read from the form, so it changes as choices are made.
function countMapped(form: FormData): number {
  const services = form
    .getAll("pairing")
    .map(String)
    .filter((value) => value !== "")
    .map((value) => value.split("|")[0]);
  return new Set(services).size;
}

export function SettingsForm({
  initial,
  childId,
  specialists,
  lockedSpecialist,
  branchName,
  admittedOn,
  planMonthLabel,
  planBlockedReason,
  diagnoses,
  services,
  unassigned,
}: {
  initial: SettingsFormState;
  childId: string;
  specialists: { id: string; name: string; active: boolean }[];
  /** Set when a specialist is working with the child: the lead specialist is fixed to this person. */
  lockedSpecialist?: { id: string; name: string };
  branchName: string;
  admittedOn: string;
  /** The admission month, where the initial plan is created (D7). */
  planMonthLabel: string;
  /** Why the initial plan cannot be created by this person now; empty when it can. */
  planBlockedReason: string;
  /** Intake diagnoses, shown read-only. Each is the name, with a flag for deactivated ones. */
  diagnoses: { name: string; active: boolean }[];
  services: SettingsService[];
  /** Therapists attached to the child but assigned to no service. Saving without a service removes their access. */
  unassigned: string[];
}) {
  const [state, action, pending] = useActionState(saveSettings, initial);
  const formRef = useRef<HTMLFormElement>(null);
  const [mapped, setMapped] = useState(() => new Set(initial.pairings.map((pairing) => pairing.therapyId)).size);

  // A failed save redraws the form with the values that were chosen, so the count is read again from it.
  const formKey = [state.error, state.specialistId, state.pairings.map(pairingKey).join(",")].join("|");
  useEffect(() => {
    if (formRef.current) {
      setMapped(countMapped(new FormData(formRef.current)));
    }
  }, [formKey]);

  const chosenFor = (therapyId: string): Pairing | undefined =>
    state.pairings.find((pairing) => pairing.therapyId === therapyId);

  return (
    <form
      action={action}
      className="intake-form"
      key={formKey}
      ref={formRef}
      onChange={(event) => setMapped(countMapped(new FormData(event.currentTarget)))}
    >
      <input type="hidden" name="id" value={childId} />
      {state.error ? (
        <p className="error" role="alert">
          {state.error}
        </p>
      ) : null}
      {unassigned.length > 0 ? (
        <p className="notice" role="status">
          {unassigned.join(", ")} {unassigned.length === 1 ? "is" : "are"} attached to this child but assigned to no
          service. Saving without a service removes their access.
        </p>
      ) : null}

      <div className="intake-columns">
        <div className="intake-column">
          <section className="intake-section" aria-labelledby="settings-lead">
            <h2 id="settings-lead">A. Clinical lead and intake summary</h2>
            <div className="form">
              {lockedSpecialist ? (
                <>
                  <label>
                    Lead child specialist
                    <output className="readonly-value settings-highlight">{lockedSpecialist.name}</output>
                  </label>
                  <input type="hidden" name="specialistId" value={lockedSpecialist.id} />
                </>
              ) : (
                <label>
                  Lead child specialist
                  <select
                    name="specialistId"
                    required
                    defaultValue={state.specialistId}
                    className="settings-highlight"
                  >
                    {specialists.map((person) => (
                      <option key={person.id} value={person.id}>
                        {person.name}
                        {person.active ? "" : " · Deactivated"}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Admission date
                <output className="readonly-value settings-highlight">{admittedOn}</output>
              </label>
              <div>
                <strong>Intake medical diagnoses</strong>
                <p className="chip-row" aria-label="Intake medical diagnoses">
                  {diagnoses.length === 0
                    ? "None recorded"
                    : diagnoses.map((diagnosis) => (
                        <span key={diagnosis.name} className="service-chip">
                          {diagnosis.active ? diagnosis.name : `${diagnosis.name} · Deactivated`}
                        </span>
                      ))}
                </p>
              </div>
            </div>
          </section>
        </div>

        <div className="intake-column">
          <section className="intake-section" aria-labelledby="settings-services">
            <h2 id="settings-services">B. Enrolled services and branch therapist mapping</h2>
            <div className="form">
              <p className="hint">Choose one therapist from {branchName} for each enrolled service.</p>
              <div className="service-grid">
                {services.map((service) => {
                  const chosen = chosenFor(service.id);
                  return (
                    <div key={service.id} className="service-card is-enrolled">
                      <p>
                        <strong>
                          {service.name}
                          {service.active ? "" : " · Deactivated"}
                        </strong>
                      </p>
                      <select
                        name="pairing"
                        aria-label={`Therapist for ${service.name}`}
                        defaultValue={chosen ? `${service.id}|${chosen.userId}` : ""}
                      >
                        <option value="">Choose a therapist</option>
                        {service.therapists.map((person) => (
                          <option key={person.id} value={`${service.id}|${person.id}`}>
                            {person.name}
                            {person.active ? "" : " · Deactivated"}
                          </option>
                        ))}
                      </select>
                      {service.therapists.length === 0 ? (
                        <span className="hint">No therapist in {branchName} is qualified for this service yet.</span>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      </div>

      <div className="intake-footer">
        <p className="intake-summary" aria-live="polite">
          {branchName} • {mapped} of {services.length} enrolled{" "}
          {services.length === 1 ? "service" : "services"} mapped
        </p>
        <div className="row-actions">
          <button className="button secondary" type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save Settings"}
          </button>
          <button
            className="button"
            type="submit"
            name="intent"
            value="plan"
            disabled={pending || planBlockedReason !== ""}
            aria-describedby="create-plan-note"
          >
            Save &amp; Create Initial Monthly Plan →
          </button>
        </div>
        <p className="hint" id="create-plan-note">
          {planBlockedReason || `Creates the plan for ${planMonthLabel}, the admission month.`}
        </p>
      </div>
    </form>
  );
}
