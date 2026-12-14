# UI and UX guidelines

For every new or changed page. Settings (ad57923) is the reference. Other pages do not follow all of this yet; bring a page up to it when you change it, and do not widen a task just to do so.

## Page layout
- Model pages on Windows 11 Settings: a page title, then rows. No card titles; group rows under a short subtitle (`SettingsSection`), or none when the page title already says it.
- Split large areas into subpages with a landing page, not tabs.
- A control that changes the whole page (a scope switch) goes on the right of the title row (`PageHeader` `actions`).
- Explanations go at the top, under the title. Never leave a paragraph at the bottom of a page. Keep it to a few short sentences.
- Order by use: everyday settings first, maintenance (updates, reset) last.
- Use the width: put a chart or summary beside its list rather than above a half-empty row.

## Rows and accordions
- One setting is one row: optional icon, title, short description, control on the right (`SettingsRowCard`).
- Rows keep the same height. Short notes go inside the row, not in loose lines around it.
- All text starts on one column, with or without icons. Icons sit in the gutter.
- Related rows go in an accordion (`SettingsExpander`), all at the same level. Do not nest accordions to hide "advanced" settings.
- An accordion's description holds all its intro text. No second intro line inside it.
- Start collapsed. At most the first, most used one starts open.
- A group that can be switched off as a whole has its switch on the accordion header. Turning it back on restores what was there.

## Text and help
- Keep visible text short. Long or optional explanations go in the info icon tooltip (`help`, `InfoTooltip`, `HelpLabel`).
- Keep visible: warnings, errors, empty states and anything that needs action.
- A disabled control says why (`LockedTooltip` or a row message).

## Controls
- **Buttons:** one size (32px high, 120px minimum width in rows and accordion headers).
- **Icon-only buttons:** only for a clear, repeated action such as "Open directory". Square, with a tooltip and an `aria-label`.
- **Dropdowns:** one look, through `OptionDropdown`; same width in a column of rows.
- **A few exclusive choices:** `SegmentedControl`, the same height as buttons.
- **Several choices at once:** a multi-select dropdown, not every option laid out as checkboxes or switches (for example the skills of a Dispatch schedule or conversation).
- **On/off:** `Switch`.
- **Paths:** pick them with the system dialog; do not ask the user to type one.

## Saving
- Settings save on their own: switches and dropdowns at once, sliders after a pause, text on Enter or blur. No Save buttons or save bars (`utils/autoSave.ts`).
- Keep the user's value when a save fails, and say so.
- "Reset to defaults" sits in a `More` accordion at the end and asks first (`SettingsReset`).

## Creating and editing records
- When the user creates or edits a record (a benchmark, a schedule, a server), use a drawer on the right, with one field per row. Not a modal.
- Modals are for confirmation only.

## Destructive actions
- Every delete, remove, clear, reject or reset asks for confirmation (`ConfirmDialog`). The text names what goes, what stays and whether it can be undone.
- Disable it while it cannot run safely (no uninstall during a download).

## Icons, tags and charts
- Short properties of an item are coloured icons with a tooltip and accessible name, not text badges. Related meanings use related glyphs (document with a magnifier / with a pencil).
- Capabilities use the same icons and colours everywhere (`ModelCapabilityIcons`). Where the name matters, show a button-like tag with icon and label.
- Colour never carries meaning alone: add a glyph, text or border style.
- Charts and their lists highlight each other on hover; the chart is centred against its list.

## Always
- Use theme tokens only, and check light and dark.
- Keyboard focus reaches every tooltip and control; icons have accessible names.
- Anything loaded from the internet has a skeleton and a Try again block.
