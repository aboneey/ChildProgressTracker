"use client";

import { unstable_rethrow, usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DialogButton } from "@/components/admin/dialog";
import { restartReport, saveReport, writeReportWithAi, type ReportSave } from "@/server/reports/actions";
import { newRevision } from "@/server/reports/revision";
import type { ReportSource } from "@/server/reports/source";
import { TEXT_MAX, type ReportText } from "@/server/reports/text";
import { AiPrivacyNote, AiSubmitButton } from "./report-ai";
import { ReportResults } from "./report-results";

const NOT_CONFIRMED = "Your changes may not have been saved. Check your connection and try again.";

// The draft report. Every part of the wording can be edited; the results beside it cannot. Leaving a field saves, and
// so does "Save edits". Approving saves what is on the screen and approves it in one step.
export function ReportEditor({
  planId,
  reportId,
  revision,
  initial,
  source,
  notes,
  savedAt: firstSavedAt,
  aiReady,
}: {
  planId: string;
  reportId: string;
  revision: string;
  initial: ReportText;
  source: ReportSource;
  /** The specialist's own notes, by service. Shown for reference only. */
  notes: Record<string, { title: string; note: string }[]>;
  savedAt: string;
  aiReady: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [text, setText] = useState(initial);
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  const [savedAt, setSavedAt] = useState(firstSavedAt);
  const [busy, setBusy] = useState<"" | "saving" | "approving">("");
  const [error, setError] = useState("");
  // Saves run one after the other, each from the revision the one before it left.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const seen = useRef([revision]);
  const waiting = useRef(0);
  const dirty = JSON.stringify(text) !== saved;

  useEffect(() => {
    if (!dirty) {
      return;
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function save(approve: boolean) {
    const sent = text;
    setBusy(approve ? "approving" : "saving");
    waiting.current += 1;
    queue.current = queue.current.then(async () => {
      const next = newRevision();
      let result: ReportSave;
      try {
        result = await saveReport({ reportId, seen: seen.current, next, approve, text: sent });
      } catch (caught) {
        unstable_rethrow(caught);
        // The save may have arrived without its answer coming back, so its revision counts as one of ours.
        seen.current = [...seen.current, next].slice(-20);
        result = { error: NOT_CONFIRMED, savedAt: "" };
      }
      waiting.current -= 1;
      if (waiting.current === 0) {
        setBusy("");
      }
      setError(result.error);
      if (result.error === "") {
        seen.current = [next];
        setSaved(JSON.stringify(sent));
        setSavedAt(result.savedAt);
        if (approve) {
          // Without the address's message about the draft, which no longer applies.
          router.replace(pathname);
          router.refresh();
        }
      }
    });
  }

  const leaveField = () => {
    if (dirty && busy !== "approving") {
      save(false);
    }
  };
  const setService = (index: number, change: Partial<ReportText["services"][number]>) =>
    setText((current) => ({
      ...current,
      services: current.services.map((service, at) => (at === index ? { ...service, ...change } : service)),
    }));

  return (
    <div className="stack">
      <section className="panel form report-paper" aria-label="Report for parents">
        <label>
          Highlights of the month
          <textarea
            rows={4}
            maxLength={TEXT_MAX.highlights}
            value={text.highlights}
            disabled={busy === "approving"}
            onChange={(event) => setText((current) => ({ ...current, highlights: event.target.value }))}
            onBlur={leaveField}
          />
        </label>
        {source.services.map((service, index) => (
          <div key={service.therapyId} className="report-service form">
            <div>
              <h4>{service.name}</h4>
              <ReportResults service={service} />
            </div>
            <label>
              <span>
                How it went<span className="sr-only"> in {service.name}</span>
              </span>
              <textarea
                rows={3}
                maxLength={TEXT_MAX.summary}
                value={text.services[index].summary}
                disabled={busy === "approving"}
                onChange={(event) => setService(index, { summary: event.target.value })}
                onBlur={leaveField}
              />
            </label>
            {(notes[service.therapyId] ?? []).length > 0 ? (
              <details>
                <summary>Show your notes this month (parents do not see these)</summary>
                <ul>
                  {notes[service.therapyId].map((entry, at) => (
                    <li key={at}>
                      <strong>{entry.title}:</strong> {entry.note}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
            <label>
              <span>
                Next month<span className="sr-only"> in {service.name}</span>
              </span>
              <textarea
                rows={2}
                maxLength={TEXT_MAX.nextFocus}
                value={text.services[index].nextFocus}
                disabled={busy === "approving"}
                onChange={(event) => setService(index, { nextFocus: event.target.value })}
                onBlur={leaveField}
              />
            </label>
          </div>
        ))}
        <label>
          Activities to try at home (left out of the report when empty)
          <textarea
            rows={4}
            maxLength={TEXT_MAX.homeActivities}
            value={text.homeActivities}
            disabled={busy === "approving"}
            onChange={(event) => setText((current) => ({ ...current, homeActivities: event.target.value }))}
            onBlur={leaveField}
          />
        </label>
      </section>
      {source.summary.reported < source.summary.total ? (
        <p className="hint">Goals with no progress reported are shown to parents as “Not reported”.</p>
      ) : null}
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="intake-footer">
        <p className="intake-summary" aria-live="polite">
          {busy === "saving"
            ? "Saving…"
            : busy === "approving"
              ? "Approving…"
              : dirty
                ? "Changes not saved yet"
                : `Last saved: ${savedAt}`}
        </p>
        <div className="row-actions">
          {aiReady ? (
            <DialogButton label="Write with AI" title="Let the AI write this draft?" disabled={busy === "approving"}>
              <p>This replaces all the wording with a new AI draft. Your edits are lost. It can take a minute.</p>
              <AiPrivacyNote />
              <form action={writeReportWithAi}>
                <input type="hidden" name="planId" value={planId} />
                <AiSubmitButton label="Replace with an AI draft" />
              </form>
            </DialogButton>
          ) : null}
          <DialogButton label="Start again" title="Write the draft again?" disabled={busy === "approving"}>
            <p>This replaces all the wording below with a new draft from the locked results. Your edits are lost.</p>
            <form action={restartReport}>
              <input type="hidden" name="planId" value={planId} />
              <button className="button" type="submit">
                Replace my wording
              </button>
            </form>
          </DialogButton>
          <button type="button" className="button secondary" disabled={busy !== "" || !dirty} onClick={() => save(false)}>
            Save edits
          </button>
          <button type="button" className="button button--approve" disabled={busy === "approving"} onClick={() => save(true)}>
            Approve report
          </button>
        </div>
      </div>
    </div>
  );
}
