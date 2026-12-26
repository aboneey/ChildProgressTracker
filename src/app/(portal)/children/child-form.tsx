"use client";

import { useActionState, useState } from "react";
import { saveChild, type ChildFormState } from "@/server/children/actions";
import { pairingKey, therapistsForTherapy, type Pairing } from "@/server/children/eligibility";
import type { PersonOption, TherapistOption, TherapyOption } from "@/server/children/query";
import type { BranchChoice } from "@/server/children/branch";

export function ChildForm({
  specialists,
  branches,
  therapists,
  therapies,
  initial,
  childId,
  unpairedNames = [],
  lockedSpecialist,
}: {
  specialists: PersonOption[];
  /** Set when a specialist is working with the child: the specialist is fixed to this person. */
  lockedSpecialist?: { id: string; name: string };
  branches: BranchChoice[];
  therapists: TherapistOption[];
  therapies: TherapyOption[];
  initial: ChildFormState;
  childId?: string;
  /** Therapists attached to the child who are not paired with any therapy yet. */
  unpairedNames?: string[];
}) {
  const [state, action, pending] = useActionState(saveChild, initial);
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
    state.therapyIds.join(","),
    state.pairings.map(pairingKey).join(","),
  ].join("|");

  return (
    <form action={action} className="panel form" key={formKey}>
      {childId ? <input type="hidden" name="id" value={childId} /> : null}
      {state.error ? (
        <p className="error" role="alert">
          {state.error}
        </p>
      ) : null}
      <ChildFields
        state={state}
        specialists={specialists}
        branches={branches}
        therapists={therapists}
        therapies={therapies}
        unpairedNames={unpairedNames}
        lockedSpecialist={lockedSpecialist}
      />
      <button className="button" type="submit" disabled={pending}>
        {pending ? "Saving…" : childId ? "Save child" : "Enroll child"}
      </button>
    </form>
  );
}

function ChildFields({
  state,
  specialists,
  branches,
  therapists,
  therapies,
  unpairedNames,
  lockedSpecialist,
}: {
  state: ChildFormState;
  specialists: PersonOption[];
  lockedSpecialist?: { id: string; name: string };
  branches: BranchChoice[];
  therapists: TherapistOption[];
  therapies: TherapyOption[];
  unpairedNames: string[];
}) {
  const [status, setStatus] = useState(state.status === "INACTIVE" ? "INACTIVE" : "ACTIVE");
  const [retained, setRetained] = useState(status === "INACTIVE" ? state.retained : true);
  const [enrolled, setEnrolled] = useState<string[]>(state.therapyIds);
  const [branchId, setBranchId] = useState(state.branchId);
  const [pairs, setPairs] = useState<Pairing[]>(state.pairings);

  const isPaired = (therapyId: string, userId: string) =>
    pairs.some((pairing) => pairing.therapyId === therapyId && pairing.userId === userId);

  // Unticking a therapy also clears the therapist chosen for it, so nothing is left behind.
  function setTherapyEnrolled(therapyId: string, on: boolean) {
    setEnrolled((current) =>
      on ? [...current, therapyId] : current.filter((id) => id !== therapyId),
    );
    if (!on) {
      setPairs((current) => current.filter((pairing) => pairing.therapyId !== therapyId));
    }
  }

  function setPaired(therapyId: string, userId: string, on: boolean) {
    setPairs((current) => {
      const without = current.filter(
        (pairing) => !(pairing.therapyId === therapyId && pairing.userId === userId),
      );
      return on ? [...without, { therapyId, userId }] : without;
    });
  }

  return (
    <>
      <label>
        Child ID
        <input name="code" required maxLength={20} defaultValue={state.code} autoComplete="off" />
      </label>
      <label>
        Name
        <input name="name" required maxLength={80} defaultValue={state.name} autoComplete="name" />
      </label>
      <label>
        Date of birth
        <input name="dateOfBirth" type="date" required defaultValue={state.dateOfBirth} />
      </label>
      <label>
        Enrollment date
        <input name="enrolledOn" type="date" required defaultValue={state.enrolledOn} />
      </label>
      <label>
        Status
        <select
          name="status"
          value={status}
          onChange={(event) => {
            const next = event.target.value === "INACTIVE" ? "INACTIVE" : "ACTIVE";
            setStatus(next);
            if (next === "ACTIVE") {
              setRetained(true);
            }
          }}
        >
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </select>
      </label>
      <label className="check">
        <input
          type="checkbox"
          name="retained"
          value="true"
          checked={retained}
          disabled={status === "ACTIVE"}
          onChange={(event) => setRetained(event.target.checked)}
        />
        <span>Keep this record</span>
      </label>
      <p className="hint">
        An inactive child stays on file while this is on. Turning it off marks the record for
        later removal. Nothing is deleted now.
      </p>
      {lockedSpecialist ? (
        <div className="stack">
          <p>Child specialist: {lockedSpecialist.name}</p>
          <input type="hidden" name="specialistId" value={lockedSpecialist.id} />
        </div>
      ) : (
        <label>
          Child specialist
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

      <label>
        Branch
        <select name="branchId" required value={branchId} onChange={(event) => setBranchId(event.target.value)}>
          <option value="">Choose a branch</option>
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name}
              {branch.active ? "" : " · Deactivated"}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="checks">
        <legend>Enrolled for, and the therapist for each</legend>
        {therapies.length === 0 ? (
          <p>No therapies are set up yet. Add them on the Therapies screen.</p>
        ) : (
          therapies.map((therapy) => {
            const on = enrolled.includes(therapy.id);
            // Therapists work in one branch: offer the chosen branch's therapists, and keep anyone already
            // paired with the child so that saving cannot drop them silently.
            const inBranch = therapists.filter(
              (person) => person.branchId === branchId || pairs.some((pairing) => pairing.userId === person.id),
            );
            const candidates = therapistsForTherapy(
              inBranch,
              therapy.id,
              pairs.filter((pairing) => pairing.therapyId === therapy.id).map((pairing) => pairing.userId),
            );
            return (
              <div className="therapy-choice" key={therapy.id}>
                <label className="check">
                  <input
                    type="checkbox"
                    name="enrolledTherapy"
                    value={therapy.id}
                    checked={on}
                    onChange={(event) => setTherapyEnrolled(therapy.id, event.target.checked)}
                  />
                  <span>
                    {therapy.name}
                    {therapy.active ? "" : " · Deactivated"}
                  </span>
                </label>

                {on ? (
                  <div className="therapist-picks">
                    {candidates.length === 0 ? (
                      <p className="hint">
                        No therapist is qualified for {therapy.name} yet.
                      </p>
                    ) : (
                      candidates.map((person) => (
                        <label key={person.id} className="check">
                          <input
                            type="checkbox"
                            name="pairing"
                            value={`${therapy.id}|${person.id}`}
                            checked={isPaired(therapy.id, person.id)}
                            onChange={(event) =>
                              setPaired(therapy.id, person.id, event.target.checked)
                            }
                          />
                          <span>
                            {person.name}
                            {person.active ? "" : " · Deactivated"}
                            {person.qualified ? "" : " · no longer qualified"}
                          </span>
                        </label>
                      ))
                    )}
                  </div>
                ) : null}
              </div>
            );
          })
        )}
        <p className="hint">
          Tick a therapy, then the therapist who will work with the child on it. Only therapists
          qualified for that therapy are offered.
        </p>
      </fieldset>

      {unpairedNames.length > 0 ? (
        <p className="hint" role="status">
          Not yet paired with a therapy: {unpairedNames.join(", ")}. They lose access to this child
          when you save unless you pair them with a therapy above.
        </p>
      ) : null}
    </>
  );
}
