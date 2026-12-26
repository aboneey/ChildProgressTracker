// Rules shared by the administrator-managed lists: branches, diagnoses and therapies.
// No database or framework imports, so every rule can be tested on its own.

export const NAME_MAX = 80;
export const CODE_MAX = 20;

// A short form such as "ASD" or "PT". Letters, numbers, spaces, dots, slashes and hyphens.
const CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 ./-]*$/;

export type Named = { id: string; name: string };
export type Coded = Named & { code: string | null };

export const BUILT_IN_REASON =
  "This entry is built in: children's free-text answers are kept against it, so it cannot be changed, deactivated or removed.";

export function normalizeLabel(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

// Matches the database's case-insensitive unique indexes, so a clash is reported
// politely here before the database has to refuse it.
export function labelKey(value: string): string {
  return normalizeLabel(value).toLowerCase();
}

export function describeUsage(childCount: number): string {
  if (childCount === 0) {
    return "0 children";
  }
  return childCount === 1 ? "1 child" : `${childCount} children`;
}

export function reviewName(
  raw: string,
  options: { noun: string; others: readonly Named[]; selfId?: string },
): { error: string; name: string } {
  const name = normalizeLabel(raw);
  if (!name) {
    return { error: `Enter a ${options.noun} name.`, name };
  }
  if (name.length > NAME_MAX) {
    return { error: `Use ${NAME_MAX} characters or fewer for the ${options.noun} name.`, name };
  }
  const key = labelKey(name);
  const clash = options.others.find((row) => row.id !== options.selfId && labelKey(row.name) === key);
  if (clash) {
    return { error: `A ${options.noun} named "${clash.name}" already exists.`, name };
  }
  return { error: "", name };
}

// The short form is optional. Blank means none.
export function reviewCode(
  raw: string,
  options: { others: readonly Coded[]; selfId?: string },
): { error: string; code: string | null } {
  const code = normalizeLabel(raw);
  if (!code) {
    return { error: "", code: null };
  }
  if (code.length > CODE_MAX || !CODE_PATTERN.test(code)) {
    return {
      error: `Use letters, numbers, spaces, dots, slashes or hyphens, up to ${CODE_MAX} characters, for the short form.`,
      code,
    };
  }
  const key = labelKey(code);
  const clash = options.others.find(
    (row) => row.id !== options.selfId && row.code !== null && labelKey(row.code) === key,
  );
  if (clash) {
    return { error: `The short form "${clash.code}" is already used.`, code };
  }
  return { error: "", code };
}

export type CatalogueRowInput = {
  isOther: boolean;
  active: boolean;
  /** How many children use this entry. Deleting is refused while this is above zero. */
  inUse: number;
  /** The word for one entry, for example "diagnosis", used in messages. */
  noun: string;
};

export type CatalogueRowState = {
  canEdit: boolean;
  editReason: string;
  canToggle: boolean;
  toggleLabel: "Activate" | "Deactivate";
  toggleReason: string;
  canDelete: boolean;
  deleteReason: string;
};

// What each row's buttons can do right now. Every row shows the same three buttons;
// the ones that cannot be used are disabled, so the row keeps its shape.
export function catalogueRowState(input: CatalogueRowInput): CatalogueRowState {
  const toggleLabel = input.active ? "Deactivate" : "Activate";

  if (input.isOther) {
    return {
      canEdit: false,
      editReason: BUILT_IN_REASON,
      canToggle: false,
      toggleLabel,
      toggleReason: BUILT_IN_REASON,
      canDelete: false,
      deleteReason: BUILT_IN_REASON,
    };
  }

  const inUse = input.inUse > 0;
  const who = input.inUse === 1 ? "1 child uses" : `${input.inUse} children use`;
  return {
    canEdit: true,
    editReason: "",
    canToggle: true,
    toggleLabel,
    toggleReason: "",
    canDelete: !inUse,
    deleteReason: inUse ? `${who} this ${input.noun}. Deactivate it instead.` : "",
  };
}
