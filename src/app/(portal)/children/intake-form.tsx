"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { ChipGroup } from "@/components/shell/chip-group";
import type { BranchChoice } from "@/server/children/branch";
import type { DiagnosisOption, PersonOption, TherapyOption } from "@/server/children/query";
import { saveIntake, type IntakeFormState } from "@/server/children/intake-actions";
import { intakeSummary } from "@/server/children/intake-summary";
import { ageLabel } from "@/server/children/profile";

// Whether each "Others / specify" choice is ticked, read from the form. Its text box is shown only when ticked.
function othersOf(form: FormData, othersDiagnosisId: string | null): { diagnosis: boolean; service: boolean } {
  return {
    diagnosis: othersDiagnosisId !== null && form.getAll("diagnosis").map(String).includes(othersDiagnosisId),
    service: form.get("otherService") === "yes",
  };
}

// The summary line reads the form's current values, so it changes as the person types or ticks a box.
function summaryOf(form: FormData, branchNames: ReadonlyMap<string, string>): string[] {
  return intakeSummary({
    branchName: branchNames.get(String(form.get("branchId") ?? "")) ?? null,
    diagnosisCount: form.getAll("diagnosis").length,
    serviceCount: form.getAll("enrolledTherapy").length,
    udidNumber: String(form.get("udidNumber") ?? ""),
    dateOfBirth: String(form.get("dateOfBirth") ?? ""),
  });
}

// The student proforma: sections A to D, with two save buttons. "Save Proforma Draft" needs only what the
// database requires. "Save & Configure Therapy Settings" checks the whole record.
export function IntakeForm({
  initial,
  today,
  childId,
  specialists,
  lockedSpecialist,
  branches,
  diagnoses,
  therapies,
}: {
  initial: IntakeFormState;
  /** Today's date in the app's time zone, as YYYY-MM-DD. Used for the date limits and the age. */
  today: string;
  childId?: string;
  specialists: PersonOption[];
  /** Set when a specialist is admitting or working with the child: the specialist is fixed to this person. */
  lockedSpecialist?: { id: string; name: string };
  branches: BranchChoice[];
  diagnoses: DiagnosisOption[];
  therapies: TherapyOption[];
}) {
  const [state, action, pending] = useActionState(saveIntake, initial);
  const [status, setStatus] = useState(state.status === "INACTIVE" ? "INACTIVE" : "ACTIVE");
  const [dateOfBirth, setDateOfBirth] = useState(state.dateOfBirth);
  const age = ageLabel(dateOfBirth, today);
  const formRef = useRef<HTMLFormElement>(null);
  const branchNames = useMemo(() => new Map(branches.map((branch) => [branch.id, branch.name])), [branches]);
  const othersDiagnosisId = diagnoses.find((diagnosis) => diagnosis.isOther)?.id ?? null;
  const [diagnosisOther, setDiagnosisOther] = useState(
    () => othersDiagnosisId !== null && state.diagnosisIds.includes(othersDiagnosisId),
  );
  const [serviceOther, setServiceOther] = useState(state.otherServiceChosen);
  const [summary, setSummary] = useState(() =>
    intakeSummary({
      branchName: branchNames.get(state.branchId) ?? null,
      diagnosisCount: state.diagnosisIds.length,
      serviceCount: state.therapyIds.length,
      udidNumber: state.udidNumber,
      dateOfBirth: state.dateOfBirth,
    }),
  );

  // A failed save redraws the form with the values that were typed, so the fields are reset from the state.
  const formKey = [
    state.error,
    state.code,
    state.name,
    state.dateOfBirth,
    state.enrolledOn,
    state.status,
    String(state.retained),
    state.specialistId,
    state.branchId,
    state.fatherName,
    state.motherName,
    state.contactNumber,
    state.address,
    state.udidNumber,
    state.diagnosisIds.join(","),
    state.otherDiagnosisText,
    state.therapyIds.join(","),
    String(state.otherServiceChosen),
    state.otherServiceText,
    state.warnings.join("|"),
  ].join("|");

  // After a failed save the form is redrawn with the saved values, so the summary is read again from it.
  useEffect(() => {
    if (formRef.current) {
      const form = new FormData(formRef.current);
      setSummary(summaryOf(form, branchNames));
      const others = othersOf(form, othersDiagnosisId);
      setDiagnosisOther(others.diagnosis);
      setServiceOther(others.service);
    }
  }, [formKey, branchNames, othersDiagnosisId]);

  return (
    <form
      action={action}
      className="intake-form"
      key={formKey}
      ref={formRef}
      onChange={(event) => {
        const form = new FormData(event.currentTarget);
        setSummary(summaryOf(form, branchNames));
        const others = othersOf(form, othersDiagnosisId);
        setDiagnosisOther(others.diagnosis);
        setServiceOther(others.service);
      }}
    >
      {childId ? <input type="hidden" name="id" value={childId} /> : null}
      {state.error ? (
        <p className="error" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.warnings.map((warning) => (
        <p key={warning} className="notice" role="status">
          {warning}
        </p>
      ))}

      <div className="intake-columns">
        <div className="intake-column">
          <details className="intake-section" open>
            <summary>A. Administrative and branch</summary>
            <div className="form">
              <div className="form-row">
                <label>
                  Admission no.
                  <output className="readonly-value">
                    {state.code || <span className="hint">Assigned when saved</span>}
                  </output>
                </label>
                <label>
                  Date of admission
                  <input name="enrolledOn" type="date" required defaultValue={state.enrolledOn} />
                </label>
              </div>
              <label>
                Centre branch
                <select name="branchId" required defaultValue={state.branchId}>
                  <option value="">Choose a branch</option>
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                      {branch.active ? "" : " · Deactivated"}
                    </option>
                  ))}
                </select>
              </label>
              {lockedSpecialist ? (
                <>
                  <p className="hint">Lead child specialist: {lockedSpecialist.name}</p>
                  <input type="hidden" name="specialistId" value={lockedSpecialist.id} />
                </>
              ) : (
                <label>
                  Lead child specialist
                  <select name="specialistId" required defaultValue={state.specialistId}>
                    <option value="">Choose a specialist</option>
                    {specialists.map((person) => (
                      <option key={person.id} value={person.id}>
                        {person.name}
                        {person.active ? "" : " · Deactivated"}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <fieldset className="segmented">
                <legend>Enrolment status</legend>
                <label>
                  <input
                    type="radio"
                    name="status"
                    value="ACTIVE"
                    checked={status === "ACTIVE"}
                    onChange={() => setStatus("ACTIVE")}
                  />
                  Active
                </label>
                <label>
                  <input
                    type="radio"
                    name="status"
                    value="INACTIVE"
                    checked={status === "INACTIVE"}
                    onChange={() => setStatus("INACTIVE")}
                  />
                  Inactive
                </label>
              </fieldset>
              {status === "INACTIVE" ? (
                <label className="check">
                  <input type="checkbox" name="retained" value="true" defaultChecked={state.retained} />
                  <span>Keep on file (untick to mark for later removal)</span>
                </label>
              ) : (
                <input type="hidden" name="retained" value="true" />
              )}
            </div>
          </details>

          <details className="intake-section" open>
            <summary>B. Child and parent information</summary>
            <div className="form">
              <label>
                Student full name
                <input name="name" required maxLength={80} defaultValue={state.name} autoComplete="off" />
              </label>
              <div className="form-row">
                <label>
                  Date of birth
                  <input
                    name="dateOfBirth"
                    type="date"
                    required
                    max={today}
                    defaultValue={state.dateOfBirth}
                    onChange={(event) => setDateOfBirth(event.target.value)}
                  />
                </label>
                <label>
                  Age
                  <output className="readonly-value" aria-live="polite">
                    {age || <span className="hint">Set the date of birth</span>}
                  </output>
                </label>
              </div>
              <label>
                Father&apos;s name
                <input name="fatherName" maxLength={80} defaultValue={state.fatherName} autoComplete="off" />
              </label>
              <label>
                Mother&apos;s name
                <input name="motherName" maxLength={80} defaultValue={state.motherName} autoComplete="off" />
              </label>
              <div className="form-row">
                <label>
                  Contact number
                  <input
                    name="contactNumber"
                    type="tel"
                    inputMode="tel"
                    maxLength={16}
                    placeholder="10 digits"
                    defaultValue={state.contactNumber}
                    autoComplete="off"
                  />
                </label>
                <label>
                  UDID number
                  <input
                    name="udidNumber"
                    maxLength={40}
                    placeholder="As on the card"
                    defaultValue={state.udidNumber}
                    autoComplete="off"
                  />
                </label>
              </div>
              <label>
                Residential address
                <textarea name="address" rows={3} maxLength={500} defaultValue={state.address} />
              </label>
            </div>
          </details>
        </div>

        <div className="intake-column">
          <details className="intake-section" open>
            <summary>C. Medical diagnosis</summary>
            <div className="form">
              <ChipGroup
                legend="Diagnoses (tick all that apply)"
                name="diagnosis"
                options={diagnoses.map((diagnosis) => ({
                  value: diagnosis.id,
                  label: diagnosis.active ? diagnosis.name : `${diagnosis.name} · Deactivated`,
                }))}
                defaultValues={state.diagnosisIds}
              />
              {diagnosisOther ? (
                <label>
                  Others / specify
                  <input
                    name="otherDiagnosisText"
                    maxLength={300}
                    placeholder="Describe the diagnosis"
                    defaultValue={state.otherDiagnosisText}
                    autoComplete="off"
                  />
                </label>
              ) : null}
            </div>
          </details>

          <details className="intake-section" open>
            <summary>D. Enrolled services</summary>
            <div className="form">
              <div className="chip-grid">
                <ChipGroup
                  legend="Services the child is enrolled for"
                  name="enrolledTherapy"
                  options={therapies.map((therapy) => ({
                    value: therapy.id,
                    label: therapy.active ? therapy.name : `${therapy.name} · Deactivated`,
                  }))}
                  defaultValues={state.therapyIds}
                  trailing={
                    <label className="chip">
                      <input
                        type="checkbox"
                        name="otherService"
                        value="yes"
                        checked={serviceOther}
                        onChange={(event) => setServiceOther(event.target.checked)}
                      />
                      <span>Others / specify</span>
                    </label>
                  }
                />
              </div>
              {serviceOther ? (
                <label>
                  Others (specify service)
                  <input name="otherServiceText" maxLength={300} defaultValue={state.otherServiceText} autoComplete="off" />
                </label>
              ) : null}
            </div>
          </details>
        </div>
      </div>

      <div className="intake-footer">
        <p className="intake-summary" aria-live="polite">
          {summary.join(" • ")}
        </p>
        <div className="row-actions">
          <button className="button secondary" type="submit" name="mode" value="draft" disabled={pending}>
            {pending ? "Saving…" : "Save Proforma Draft"}
          </button>
          <button className="button" type="submit" name="mode" value="complete" disabled={pending}>
            {pending ? "Saving…" : "Save & Configure Therapy Settings →"}
          </button>
        </div>
      </div>
    </form>
  );
}
