// A group of tick-box chips, such as diagnoses or enrolled services. Each chip is a real checkbox, so
// keyboard and screen-reader use works the same as a plain form. The selected look comes from CSS
// (`:has(input:checked)`), so the group can be rendered on the server with no client code.

import type { ReactNode } from "react";

export type ChipOption = { value: string; label: string };

export function ChipGroup({
  legend,
  name,
  options,
  defaultValues = [],
  trailing,
}: {
  legend: string;
  name: string;
  options: readonly ChipOption[];
  defaultValues?: readonly string[];
  /** A chip that is not one of the options, such as a tick box that shows a text box. Shown after the options. */
  trailing?: ReactNode;
}) {
  return (
    <fieldset className="chip-group">
      <legend>{legend}</legend>
      <div className="chip-row">
        {options.map((option) => (
          <label key={option.value} className="chip">
            <input type="checkbox" name={name} value={option.value} defaultChecked={defaultValues.includes(option.value)} />
            <span>{option.label}</span>
          </label>
        ))}
        {trailing}
      </div>
    </fieldset>
  );
}
