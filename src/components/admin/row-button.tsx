import { ActionIcon, type IconName } from "./icons";

// A button in a row's Actions column: an icon, with the label kept for screen readers and shown
// under the icon on phones. A button that cannot be used is disabled, and its reason is the tooltip.

export function RowSubmit({
  icon,
  label,
  disabled = false,
  reason = "",
}: {
  icon: IconName;
  label: string;
  disabled?: boolean;
  reason?: string;
}) {
  return (
    <button
      className="button secondary"
      type="submit"
      disabled={disabled}
      title={disabled && reason ? reason : label}
    >
      <ActionIcon name={icon} />
      <span className="action-label">{label}</span>
    </button>
  );
}
