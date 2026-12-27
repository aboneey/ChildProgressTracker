export type ChildStatus = "ACTIVE" | "INACTIVE";

export type ChildDraft = {
  code: string;
  name: string;
  dateOfBirth: string;
  enrolledOn: string;
  status: string;
  retained: boolean;
  specialistId: string;
  branchId: string;
  therapyIds: string[];
};

export type ChildInput = {
  code: string;
  name: string;
  dateOfBirth: string;
  enrolledOn: string;
  status: ChildStatus;
  retained: boolean;
  specialistId: string;
  branchId: string;
  therapyIds: string[];
};

const CODE = /^[A-Z0-9][A-Z0-9-]{1,19}$/;

export function calendarDate(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function parseCalendarDate(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    return null;
  }
  return value;
}

export function formatChildDate(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00.000Z`));
}

export function ageLabel(dateOfBirth: string, today: string): string {
  const birth = parseCalendarDate(dateOfBirth);
  const now = parseCalendarDate(today);
  if (!birth || !now) {
    return "";
  }
  const [year, month, day] = birth.split("-").map(Number);
  const [todayYear, todayMonth, todayDay] = now.split("-").map(Number);
  let months = (todayYear - year) * 12 + (todayMonth - month);
  if (todayDay < day) {
    months -= 1;
  }
  if (months < 0) {
    return "";
  }
  const years = Math.floor(months / 12);
  const remaining = months % 12;
  const yearText = years === 1 ? "1 year" : `${years} years`;
  const monthText = remaining === 1 ? "1 month" : `${remaining} months`;
  if (years === 0) {
    return monthText;
  }
  if (remaining === 0) {
    return yearText;
  }
  return `${yearText}, ${monthText}`;
}

// An admission can be dated in the future, but not later than the end of next year (decision D6).
export function latestAdmissionDate(today: string): string {
  return `${Number(today.slice(0, 4)) + 1}-12-31`;
}

export function reviewChildDraft(
  draft: ChildDraft,
  today: string,
): { error: string; value: ChildInput } {
  const code = draft.code.trim().toUpperCase();
  const name = draft.name.trim().replace(/\s+/g, " ");
  const dateOfBirth = parseCalendarDate(draft.dateOfBirth.trim());
  const enrolledOn = parseCalendarDate(draft.enrolledOn.trim());
  const status: ChildStatus = draft.status === "INACTIVE" ? "INACTIVE" : "ACTIVE";
  const retained = status === "ACTIVE" ? true : draft.retained;
  const specialistId = draft.specialistId.trim();
  const branchId = draft.branchId.trim();

  const therapyIds = [...new Set(draft.therapyIds.map((id) => id.trim()).filter(Boolean))];

  const value: ChildInput = {
    code,
    name,
    dateOfBirth: dateOfBirth ?? "",
    enrolledOn: enrolledOn ?? "",
    status,
    retained,
    specialistId,
    branchId,
    therapyIds,
  };

  if (!CODE.test(code)) {
    return { error: "Use a child ID of 2 to 20 letters, numbers, or hyphens.", value };
  }
  if (!name || name.length > 80) {
    return { error: "Enter a name of 80 characters or fewer.", value };
  }
  if (!dateOfBirth) {
    return { error: "Enter a valid date of birth.", value };
  }
  if (!enrolledOn) {
    return { error: "Enter a valid enrollment date.", value };
  }
  if (draft.status !== "ACTIVE" && draft.status !== "INACTIVE") {
    return { error: "Choose active or inactive.", value };
  }
  if (dateOfBirth > today) {
    return { error: "Date of birth cannot be in the future.", value };
  }
  if (enrolledOn < dateOfBirth) {
    return { error: "Enrollment date cannot be before the date of birth.", value };
  }
  if (enrolledOn > latestAdmissionDate(today)) {
    return { error: "Admission date cannot be later than the end of next year.", value };
  }

  if (!specialistId) {
    return { error: "Choose a child specialist.", value };
  }
  if (!branchId) {
    return { error: "Choose the branch the child belongs to.", value };
  }

  return { error: "", value };
}
