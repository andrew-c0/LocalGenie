# UI and UX guidelines

For every new or changed page. Reference pages: Settings (rows), Benchmarks (tables, drawers), Playground (tools), Chat and Dispatch. Other pages adopt these rules when they change; do not widen a task to do it.

## Page layout
- Like Windows 11 Settings: a page title, then rows. No card titles. Group rows under a `SettingsSection` subtitle, or none when the title says it.
- Split large areas into subpages with a landing page, not tabs.
- A control that changes the whole page (a scope switch) sits right of the title (`PageHeader` `actions`).
- Explanations go under the title, in a few sentences. Never at the bottom.
- No Back button where the breadcrumb leads back.
- Order by use: everyday settings first, maintenance (updates, reset) last.
- Use the width: a chart or summary beside its list.
- A landing page shows what the user came for. Explain only when there is nothing yet, as a few clickable steps.
- Propose layout choices as mockups; the user picks before building.

## Rows and accordions
- One setting is one row (`SettingsRowCard`): optional icon, title, short description, control on the right.
- Rows keep the same height. Short notes go inside the row. Text starts on one column; icons sit in the gutter.
- Related rows go in an accordion (`SettingsExpander`), all at one level. No nested accordions to hide "advanced" settings.
- An accordion's description holds all its intro text. Start collapsed; at most the first, most used one opens.
- A group that can be switched off as a whole has its switch on the accordion header.

## Text and help
- Keep visible text short. Long or optional explanations go in an info tooltip (`help` prop, `InfoTooltip`, `HelpLabel`).
- Keep visible: warnings, errors, empty states, and anything that needs action.
- A disabled control says why (`LockedTooltip` or a row message).
- Do not repeat a value another control already shows.

## Controls
- **Buttons:** 32px high; 120px minimum width in rows and accordion headers.
- **One size:** no `size="small"` on a text button, nor on a toggling chip. Known exceptions: the Chat thinking toggle (`ThinkingBlock`) and the `ChipRow` tabs.
- **Icon-only buttons:** only for a clear, repeated action (such as Open directory). Square, with a tooltip and `aria-label` (`IconButton`).
- **Dropdowns:** `OptionDropdown` only; same width in a column of rows.
- **A few exclusive choices:** `SegmentedControl`, the same height as buttons.
- **Several choices at once:** `MultiSelectDropdown`, not checkboxes or switches.
- **On/off:** a Fluent `Switch`.
- **Paths:** pick with the system dialog; never ask the user to type one.

## Tool pages (input, run, result)
Built on `ToolShell` and `ToolComposer`, top to bottom:
1. **Content:** the picture, player or text. It takes the free space; pictures are scaled to fit. Input and result sit side by side and stack when narrow.
2. **Advanced settings:** a full-width, collapsed bar with a one-line summary (`OverlayBar`, `OverlayPanel`). It opens over the content, upwards, so nothing moves. Closed and disabled while a job runs.
3. **One notice place:** every error and warning, directly above the composer.
4. **Composer:** the attachment chip (only with a file), the prompt, then one button row: paper clip first, settings and facts left, actions right, primary last.
- The primary button always shows. Disabled with its reason when blocked; it becomes Cancel in place while running.
- Other actions (compare, show in folder, use as input, clear, copy) show only while usable. No row of greyed-out buttons.
- A file can be dropped on the content area (`useFileDrop`), with a highlight and a message for a wrong type.
- An attachment chip is one line, as high as the button: the name is cut with an ellipsis, the extension stays, the full name is in the tooltip (`FileNameText`).

## Conversation pages (Chat, Dispatch)
- **One column:** messages, notices, bars, landing content and composer share edges, also beside a scrollbar (`ConversationCanvas`, `scrollbar-gutter`). Only the messages scroll.
- **Composer:** one box: file chips (only with a file), the text field, then one row: paper clip, tools, skills, context; Send or Stop last. Buttons are 32px and shown from the start. Why Send is off is in its tooltip. Typing and attaching stay on while blocked.
- **Placeholder:** on a start page, says that sending starts a new conversation.
- **Start page:** no banner. The last conversation as a card, then up to four pinned and recent ones (`LANDING_RECENT_MAX`, pinned first), a row to "All conversations", the composer at the foot. Dispatch adds up to four schedule cards (`LANDING_SCHEDULES_MAX`) and "Manage schedules".
- **All conversations:** its own page: search, filters, one-line rows grouped by date.
- **Menus:** Chat cards and All chats rows have one (`ChatConversationMenu`). Dispatch start-page cards have none; All Dispatch rows and schedule runs have one (`DispatchConversationMenu`: rename, pin). Delete stays on the conversation page.
- **Extra panels** (advanced settings, plan, tool calls): a collapsed bar above the composer that opens upwards (`OverlayBar`, `OverlayPanel`).
- **Pickers in a popup** (tools, skills): one searchable, grouped list (`PickList`); unavailable items last, with the reason.

## Schedules
- Each schedule is an accordion (`SettingsExpander` in `ScheduleItem`): state icon, On/Off switch and a three-dots menu (`ItemRowMenu`) in the header. Its runs sit inside, not in the main list.

## Model lists
- One row per model, one line each (`ModelListRow`): the name column lines up, states are icons, a click opens the details.
- No text buttons in a row. Load & Chat, Remove and Delete go in the three-dots menu. A list that downloads shows a download icon with a `Download` tooltip.
- Detail pages keep a text button for their main action (`ModelPrimaryAction`).

## Overview (home page, `/`)
- Order: what needs the user (Needs you), the last conversations, then recent activity. This PC, work in progress, schedules and Playground tools sit at the side.
- No chat input. A conversation starts on Chat or Dispatch.
- One item shows once: a waiting conversation only under Needs you, a scheduled run only under Recent activity.
- A section with nothing to show is hidden. Each section links to the page with the rest.
- A short question can be answered where it shows; anything else only opens the conversation.
- Recent conversations are equal-size cards: title, latest reply, time or status, one line each.
- Show only figures the app has stored.
- Dates and times: format them through `utils/dateTime.ts` only. It uses the device's language and 12/24-hour setting, so do not add a fixed pattern.

## Tables and comparisons
- A cell is one line with an ellipsis and a tooltip. Narrow columns have a fixed width.
- Compare with figures side by side, not one metric per chart: say which way is better, tag the best (with an icon), give the change in words, and add a small bar or sparkline.
- Between runs or versions, show what differs first, with a switch for everything.

## Saving
- Settings save on their own: switches and dropdowns at once, sliders after a pause, text on Enter or blur. No Save buttons or save bars (`utils/autoSave.ts`).
- Keep the user's value when a save fails, and say so.
- "Reset to defaults" sits in a `More` accordion at the end and asks first (`SettingsReset`).

## Creating and editing records
- A benchmark, schedule, server, skill or memory is created or edited in a right-side drawer, one field per row (`FormDrawer`). Not a modal.
- Modals are for confirmation only (`ConfirmDialog`).
- Closing a drawer with unsaved edits asks first ("Discard changes?").
- A record's row (skill, memory, schedule) has Edit and Delete in a three-dots menu (`ItemRowMenu`, a 32px square); an On/Off switch stays on the row.
- Drawers and dialogs start below the title bar (`--title-bar-height`), so the window buttons work.

## Model selector (header)
- `ModelSelectorPopover`, two columns. Left (`SelectedModelPanel`): name, quant and size, capability icons, RAM with a bar, "Run on" (`RunOnRow`), the action buttons, Manage models. Right: a fixed-height scrolling list.
- A click on a row only selects. Load, Reload on <compute> and Unload are the buttons (labels in `utils/modelPicker.ts`). Picking a compute only remembers it until then.
- Unknown figures are hidden, not guessed. (unverified: not checked per field)

## Destructive actions
- Every delete, remove, clear, reject or reset asks first (`ConfirmDialog`). The text names what goes, what stays, and whether it can be undone.
- Menu items are not red; the confirmation carries the warning.
- Disable it while it cannot run safely (no uninstall during a download).

## Icons, tags and charts
- Short properties of an item are coloured icons with a tooltip and an accessible name, not text badges.
- Statuses (Dispatch, schedules) use `StatusIcon`: the word is its tooltip and accessible name. No status chips.
- Capabilities use the same icons everywhere (`ModelCapabilityIcons`). Where the name matters, a button-like tag with icon and label.
- Colour never carries meaning alone: add a glyph, text or a border style.
- Charts and their lists highlight each other on hover.

## Loading and failure
- Anything loaded from the internet shows a skeleton (`ui/Skeletons`: `SkeletonLines`, `SkeletonRows`, `SkeletonBlock`), then, on failure, a Try again block (`RetryBlock`) with a classifiable error from Rust.
- A failed refresh inside a page uses the compact `RetryBlock` (one line and a button).
- A lazily loaded route shows `RouteFallback` in the page area only; the title bar and sidebar stay.
- A conversation's messages: `ConversationMessagesState` shows text-line skeletons, then Try again on failure, then the transcript.

## Always
- Use theme tokens only, and check light and dark.
- Keyboard focus reaches every tooltip and control; icons have accessible names.
- Keep space between neighbouring controls, and the same padding on every side inside a chip or box.
- Text goes through `Typography` (`components/ui/Typography`); do not pick Fluent text components per screen.
- Fluent components set their own display, wrapping and minimum width. Override them with a more specific selector or a plain element, and check the result.
