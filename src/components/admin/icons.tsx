// Small line icons for the row actions in the admin lists. They are decorative: the text label next
// to each one is kept in the page (visually hidden on wide screens), so screen readers still read it.

export type IconName = "edit" | "power" | "trash" | "list" | "key";

const PATHS: Record<IconName, string> = {
  edit: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z",
  power: "M18.36 6.64a9 9 0 1 1-12.73 0M12 2v10",
  trash: "M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6",
  list: "M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01",
  key: "M7.5 15.5m-3.5 0a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M10 13l10-10M17 6l3 3M14 9l2 2",
};

export function ActionIcon({ name }: { name: IconName }) {
  return (
    <svg
      className="action-icon"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
