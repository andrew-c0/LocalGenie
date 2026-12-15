# UI and UX guidelines

For every new or changed page. References: Settings (rows), Benchmarks (tables, comparisons, drawers), Playground (tools), Chat and Dispatch (conversations). Other pages do not follow all of this yet; bring a page up to it when you change it, and do not widen a task just to do so.

## Page layout
- Model pages on Windows 11 Settings: a page title, then rows. No card titles; group rows under a short subtitle (`SettingsSection`), or none when the page title already says it.
- Split large areas into subpages with a landing page, not tabs.
- A control that changes the whole page (a scope switch) goes on the right of the title row (`PageHeader` `actions`).
- Explanations go at the top, under the title. Never leave a paragraph at the bottom of a page. Keep it to a few short sentences.
- No Back button where the breadcrumb already leads back (for example Dispatch > Schedules): the crumbs do it.
- Order by use: everyday settings first, maintenance (updates, reset) last.
- Use the width: put a chart or summary beside its list rather than above a half-empty row.
- A landing page shows what the user came to check (latest result and its change, the leaders), not explanation cards. Explain only when there is nothing yet, as a few clickable steps.
- Propose layout choices as mockups and let the user pick before building.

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
- Do not repeat on screen a value that another control already shows (the picture size is on its button, so not in the advanced summary).

## Controls
- **Buttons:** one size (32px high, 120px minimum width in rows and accordion headers).
- **Icon-only buttons:** only for a clear, repeated action such as "Open directory". Square, with a tooltip and an `aria-label`.
- **Dropdowns:** one look, through `OptionDropdown`; same width in a column of rows.
- **A few exclusive choices:** `SegmentedControl`, the same height as buttons.
- **Several choices at once:** a multi-select dropdown, not every option laid out as checkboxes or switches (for example the skills of a Dispatch schedule or conversation).
- **On/off:** `Switch`.
- **Paths:** pick them with the system dialog; do not ask the user to type one.

## Tool pages (input, run, result)
Built on `ToolShell` and `ToolComposer`, chat-like, top to bottom:
1. **Content:** the picture, player or text. It takes the free space and grows with the window; pictures are scaled to fit, never sized by their own pixels. Two panes (input and result) sit side by side and stack when narrow.
2. **Advanced settings:** a full-width, collapsed bar with a one-line summary. It opens *over* the content, upwards, so nothing below moves and the page does not scroll. Closed and disabled while a job runs.
3. **One notice place:** every error and warning of the page, directly above the composer.
4. **Composer:** the attachment chip (the row shows only with a file), the prompt, then one button row with all buttons: paper clip first, then settings and facts on the left, actions on the right, primary last.
- The primary button always shows, disabled with its reason when blocked, and becomes Cancel in the same place while running.
- Other actions (compare, show in folder, use as input, clear, copy) show only while they can be used; do not leave a row of greyed buttons. This is the exception to showing disabled controls.
- Wherever a file is taken, it can also be dropped on the content area (`useFileDrop`), with a highlight and a message for a wrong type.
- An attachment chip is one line, as high as the button: the name is cut with an ellipsis, the extension stays, the full name is in the tooltip (`FileNameText`).

## Conversation pages (Chat, Dispatch)
- **One column:** messages, notices, bars, landing content and composer share the same left and right edges, also beside a scrollbar (`ConversationCanvas`, `scrollbar-gutter`). Only the messages scroll.
- **Composer:** one box: file chips (only with a file), the text field, then one row: paper clip, tools, skills, context; Send or Stop last. All buttons 32px high, shown from the start. The reason Send is off is its tooltip, not a line of text. Typing and attaching stay on while blocked.
- **Placeholder:** on a start page it says that sending starts a new conversation.
- **Start page:** no status or intro banner. The last conversation as a card, up to four pinned and recent ones (pinned first), a row to "All conversations", composer at the foot. Dispatch adds up to four schedule cards (needs you first, then the most recent run) and "Manage schedules".
- **All conversations:** its own page: search, filters, one-line rows grouped by date.
- **Card menus:** Chat cards have one; Dispatch cards do not, since renaming waits until the conversation is open. Its actions sit in one three-dots menu (rename, settings, pin, delete).
- **Extra panels** (advanced settings, plan and tool calls): a collapsed bar above the composer that opens upwards over the content (`OverlayBar`, `OverlayPanel`).
- **Pickers in a popup** (tools, skills): one searchable grouped list (`PickList`), unavailable items last with the reason.

## Schedules
- Each schedule is an accordion: state icon, On/Off switch and a three-dots menu in the header; details and its runs inside. Scheduled runs live with their schedule, not in the main list.

## Model lists
- One row per model, one line each, in every list (`ModelListRow`): the name column lines up, states are icons, a click opens the details.
- No text buttons in a row. Load & Chat and Remove or Delete are in the three-dots menu; a list that downloads shows a download icon with a `Download` tooltip.
- Detail pages keep a text button for their main action.

## Overview (home page)
- What needs the user first, then the last conversations, then what finished recently; this PC, work in progress, schedules and Playground tools at the side.
- No chat input: a conversation starts on the Chat or Dispatch page.
- One item shows once: a waiting conversation only under "Needs you", a scheduled run only under "Recent activity".
- A section with nothing to show is hidden.
- A short question can be answered where it shows, the same way as in its conversation; anything else (an approval, a long list of answers) only opens it.
- Each section links to the page that holds the rest (All chats, All Dispatch, Schedules).
- Recent conversations are cards of equal size with one line each for the title, the latest reply and the time or status.
- Show only figures the app has stored; leave a kind of activity out rather than guess its time.

## Tables and comparisons
- A cell is one line with an ellipsis and a tooltip. Narrow columns have a fixed width; name columns share the rest. Row lines and hover run the full width when the table scrolls.
- Compare with figures side by side, not one metric per chart: say which way is better, tag the best (with an icon), give the factor or change in words, and add a small bar or sparkline.
- Between runs or versions, show what differs first, with a switch for everything.

## Saving
- Settings save on their own: switches and dropdowns at once, sliders after a pause, text on Enter or blur. No Save buttons or save bars (`utils/autoSave.ts`).
- Keep the user's value when a save fails, and say so.
- "Reset to defaults" sits in a `More` accordion at the end and asks first (`SettingsReset`).

## Creating and editing records
- When the user creates or edits a record (a benchmark, a schedule, a server), use a drawer on the right, with one field per row. Not a modal.
- Modals are for confirmation only.
- Closing a drawer with unsaved edits asks first (`FormDrawer`).

## List rows and overlays
- A record's row (a skill, a memory, a schedule) has its Edit and Delete in a three-dots menu; an On/Off switch stays on the row.
- The row's "…" button is a 32px square (`ItemRowMenu` sets it), also where a row or accordion header gives its buttons a minimum width.
- Drawers and dialogs start below the title bar, so the window buttons always work (`--title-bar-height`).
- One dropdown look: `OptionDropdown` (rows through `OptionRowContent`, shared with the searchable and multi-select lists). The header's model triggers look like a dropdown field.
- Buttons come in one size: no `size="small"` on a text button, chips that toggle included.

## Model selectors (header)
- Two columns in a popover: the selected model's details on the left (name, quant and size, capability icons in their usual colours, RAM with a bar, "Run on" as joined buttons, the action, Manage models), a fixed-height scrolling list on the right.
- A click on a row only selects. Load, Reload on <compute> and Unload are the buttons; picking a compute changes nothing until then. Unknown figures are hidden, never guessed.

## Destructive actions
- Every delete, remove, clear, reject or reset asks for confirmation (`ConfirmDialog`). The text names what goes, what stays and whether it can be undone.
- No red menu items: a menu's Delete looks like the other items; the confirmation carries the warning.
- Disable it while it cannot run safely (no uninstall during a download).

## Icons, tags and charts
- Short properties of an item are coloured icons with a tooltip and accessible name, not text badges. Related meanings use related glyphs (document with a magnifier / with a pencil).
- Statuses (Dispatch, schedules) use `StatusIcon`: the word is its tooltip and accessible name. No status chips.
- Capabilities use the same icons and colours everywhere (`ModelCapabilityIcons`). Where the name matters, show a button-like tag with icon and label.
- Colour never carries meaning alone: add a glyph, text or border style.
- Charts and their lists highlight each other on hover; the chart is centred against its list.

## Always
- Use theme tokens only, and check light and dark.
- Keyboard focus reaches every tooltip and control; icons have accessible names.
- Anything loaded from the internet has a skeleton and a Try again block.
- Keep space between neighbouring controls, and the same padding on every side inside a chip or box.
- Fluent's components set their own display, wrapping and minimum width. To override one, use a more specific selector or a plain element, and look at the result.
