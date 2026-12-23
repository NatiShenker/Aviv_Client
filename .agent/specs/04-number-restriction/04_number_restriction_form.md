# 04 – Number restriction / permit – Form

Prototype source: `client/pages/ExceptionForm.tsx`. Business rules and model: [overview.md](04_number_restriction_overview.md). Pattern: [00 §4.2](../00_foundations.md#42-form-screen).

---

## 1. Purpose & entry points

- **Create** a permit for a restricted number, or a restriction on one or more numbers.
- **Edit** an existing permit or restriction (dates, conditions, decision – not the type, number or underlying restriction).
- **Create:** `"הוספת הגבלה או היתר"` on the history screen. **Edit:** `"עריכה"` in an open history card (active or future records only).
- **Create based on an ended record:** `"יצירת היתר דומה"` / `"יצירת הגבלה דומה"` in an open card of an ended record (§4.11).

---

## 2. Route & parameters

| Mode | Route | Notes |
|---|---|---|
| Create | `/trainee/:traineeId/number-restriction/new` | Opens on type `"היתר למספר"` |
| Create based on | `/trainee/:traineeId/number-restriction/new?basedOn={recordKey}` | The source is taken from the loaded history; the form waits for it. Not found → a plain create form |
| Edit | `/trainee/:traineeId/number-restriction/:recordKey/edit` | `recordKey` = record type + ID, e.g. `permit-12` or `restriction-12` (restrictions and permits come from separate tables, so IDs can repeat). The record is taken from the loaded history; unknown key or an ended record → redirect to `/trainee/:traineeId/number-restriction` (replace) |

---

## 3. Layout

### 3.1 Header

FormHeader – title:

| Mode | Permit | Restriction |
|---|---|---|
| Create | `"היתר חדש"` (New permit) | `"הגבלה חדשה"` (New restriction) |
| Edit | `"עריכת היתר"` (Edit permit) | `"עריכת הגבלה"` (Edit restriction) |

The create title follows the action type selected below. Close X (aria-label `"סגירה ללא שמירה"`).

### 3.2 Block 0 (create only) – `"הגבלה או היתר"` (Restriction or permit)

1. **Title** `"הגבלה או היתר"` (`h2`) – renamed from "סוג הפעולה" (decided 2026-10-18), so the form no longer has two "סוג" titles in a row ("כיוון" was rejected: it reads as the call direction).
2. **Stacked radio** ([00 §3.8](../00_foundations.md)), 16px below, labelled by the title:

| Order | Title | Description **(proposed)** |
|---|---|---|
| 1 (default) | `"היתר למספר"` (decided 2026-10-21) | `"פתיחת מספר שחסום עבור החניך"` (Opening a number that is blocked for the trainee) |
| 2 | `"הגבלה למספר"` (decided 2026-10-21) | `"חסימת מספר אחד או יותר לחניך"` (Blocking one or more numbers for the trainee) |

3. **Number field** (12px below), by type:

| Type | Component | Hint | Button |
|---|---|---|---|
| Permit | PhoneSearchField | `"הזן את המספר המלא, כדי לאתר את ההגבלות החלות עליו עבור החניך"` (Enter the full number, to find the restrictions that apply to it for this trainee; decided 2026-10-21) | `"חיפוש"` + search icon |
| Restriction | PhoneNumbersField | `"ניתן להזין מספר אחד או יותר. כל מספר יישמר כהגבלה נפרדת"` (One or more numbers can be entered. Each number is saved as a separate restriction; decided 2026-10-21) | `"הוספה"` + plus icon |

4. **Permit lookup result** (16px below the number field, fade-in) – one of:
   - **No results card** (white card, card radius, padding 16, thin outline):
     - Text (14/18): `"אין הגבלה פעילה על המספר, ולכן אין צורך בהיתר"` (No active restriction on the number, so no permit is needed; decided 2026-10-21).
     - Link button (8px below, 14/18, `action` color, chevron pointing left): `"הגבלת המספר"` (Restrict the number; decided 2026-10-21).
   - **Restriction picker:**
     - Heading row (44px): title (14/18) at the start; at the end, when shown (§4.4), a text button (14/18, `action`): `"החלפה"` (Change) or `"ביטול"` (Cancel).
     - Hint (12/15 gray), when shown (§4.4).
     - Cards (8px below, 8px apart) in a list labelled by the title and described by the hint – **RestrictionOption** (§3.2.1). Rendered incrementally like every list (30 at a time).
     - ErrorText – restriction.
   - **While the picker is open for choosing** (§4.4) it takes the whole form below block 0: blocks 1–3 are hidden. The form scrolls as usual (no inner scroll area).

#### 3.2.1 RestrictionOption card

White card, card radius, outline 1px `action` when it is the selected restriction, 0.5px `divider` otherwise. The card body is information only and is **not** tappable; choosing happens only on the dedicated "בחירה" row, so a card is never chosen by accident while scrolling or reading.

| Part | Content |
|---|---|
| Line 1 | (padding 16) Scope label (16/20, weight 500): `"הגבלה ארצית"` / `"הגבלת פנימייה – {institute}"` (several institutes joined with `", "`) / `"הגבלה לחניך"` |
| Line 2 | (14/18 navy, 4px below) **the restriction's type** (required, decided 2026-12-15): `"הגבלה מלאה"` or `"הגבלת משך שיחה - עד X דק׳"` ([overview §3](04_number_restriction_overview.md#3-derived-display-values)). Always shown – a general restriction is always `"הגבלה מלאה"` – because a permit with a duration on a duration restriction must be longer than it (§4.9) |
| Line 3 | (14/18 gray, 4px below) date range (LTR) + `" · "` + the restriction's details (`textReason`), or `"ללא פירוט"` **(proposed, 2026-11-09; was the reason, which the server does not return)** |
| Line 4 | Only when the restriction has a permit window of its own (14/18 gray, 4px below): `"היתר בתוך ההגבלה: {permit window line}"`, e.g. `"היתר בתוך ההגבלה: שישי · טלפון משרד"` |
| Line 5 | Only when this trainee has existing permits on it (14/18 navy, 4px below): `"היתרים קיימים לחניך: {summary}"`, several joined with `"; "`. Summary format: [overview §3](04_number_restriction_overview.md#3-derived-display-values), e.g. `"16:00-19:00 · עד 15 דק׳"` |
| Choose row | Only while choosing (§4.4): a 0.5px line, then a 44px+ row with the text button `"בחירה"` + chevron (pointing left) at the end. Accessible name `"בחירה: {scope label}, {range}"`. On the currently selected restriction (after `"החלפה"`) the row shows `"נבחרה"` + check icon instead, not tappable |

### 3.3 Edit mode – locked number card (instead of block 0)

White card, card radius, padding 16, thin outline, 24px below the header:

- RecordIcon (open lock, red); next to it the phone number (16/20, LTR) and below it the full type label (14/18 gray): `"היתר למספר"` or `"הגבלה למספר"`.
- **Permits only:** a 0.5px line, then `"חל על הגבלה"` (Applies to restriction, 14/18 gray; decided 2026-10-21) and the restriction lines (scope label, type, range · details, and its permit window when it has one) as in §3.2.1 lines 1–4.

### 3.4 Block 1 – `"פרטי ההיתר"` (Permit details) / `"פרטי ההגבלה"` (Restriction details)

What, then when – the same order in every action form (decided 2026-10-18):

1. **LimitTypeSelector** – permit config (`"סוג ההיתר"`: `"היתר מלא"` / `"היתר עם הגבלת משך"`) or restriction config (`"סוג ההגבלה"`: `"הגבלה מלאה"` / `"הגבלת משך שיחה"`), stacked with the descriptions from [00 §3.9](../00_foundations.md), DurationField, ErrorText – duration.
   - **Permit on a duration restriction:** under the DurationField, the duration floor hint `"ארוך ממשך ההגבלה: X דק׳"` **(proposed)** ([00 §3.9](../00_foundations.md), §4.9).
2. **FieldIntro** `"טווח תאריכים"` (16px below):
   - Permit: with the description `"בתוך תקופת ההגבלה"` (Within the restriction's period; decided 2026-10-21)
   - Restriction: no description line (removed 2026-10-21)
3. **Date pair** – start (`"תאריך התחלה"`), end (`"תאריך סיום"`). Limits in §4.8.
4. ErrorText – dates.

### 3.5 Block 2 – `"היתר בתוך ההגבלה"` (restriction) / `"תנאי ההיתר"` (permit)

The permit window ([00 §3.10](../00_foundations.md)). The title follows the record type (decided 2026-12-15; from 2026-10-21 both were "שעות ומכשירים"):

| Record | Title | What the block defines |
|---|---|---|
| Restriction (both types) | `"היתר בתוך ההגבלה"` (Permit inside the restriction) | The one window in which the restriction does not apply – the same block as in the trainee form |
| Permit | `"תנאי ההיתר"` (The permit's conditions) | The conditions in which the permit applies |

There is no hint line under the title, no summary sentence and no result rows. The rows, in this order:

1. **ConditionAccordion `"ימים"`** (Days) – NativeMultiSelect `"ימים"` with the seven days of the week, as in the trainee form ([03 form §3.3](../03-trainee-restriction/03_trainee_restriction_form.md)).
2. **ConditionAccordion `"שעות"`** (Hours) – this form only:
   - Content: time pair – start (label `"שעת התחלה"`), end (label `"שעת סיום"`), placeholder `"--:--"`, both clearable. No hint line: `"בכל יום בטווח התאריכים"` was removed on 2026-12-23, because with days chosen the hours no longer apply to every day.
   - ErrorText – hours (at the bottom of the accordion, visible open or closed).
3. **ConditionAccordion `"מכשירים"`** (Devices) – NativeMultiSelect `"מכשירים"`, as in the trainee form.

Row summaries and empty-field texts: §4.9.

### 3.6 Block 3 – `"סיבות ואישורים"`

As in [00 §4.3](../00_foundations.md), with the number reasons list ([00 §6](../00_foundations.md)). All four fields are required, the reason too (decided 2026-10-19).

### 3.7 Footer

StickyActionBar, two columns: outline `"ביטול"` (one step back to the history list, [00 §3.1](../00_foundations.md)) and primary submit `"שמירה"`.

### 3.8 Visibility of blocks 1–3

| Situation | Blocks 1–3 |
|---|---|
| Create, restriction | Shown |
| Create, permit, no restriction selected yet | **Hidden** (only block 0 and the footer) |
| Create, permit, restriction selected, picker closed | Shown (fade-in) |
| Create, permit, picker reopened with `"החלפה"` | **Hidden** – the list takes the form. The values in blocks 1–3 are kept (including a file being uploaded) |
| Edit | Shown |

---

## 4. Behavior & states

### 4.1 Initial state

| Item | Create | Edit |
|---|---|---|
| Action type | `"היתר למספר"` | From the record, locked |
| Number area | Empty search field (permit) | Locked card (§3.3) |
| Dates | Today / tomorrow, muted (replaced when a restriction is selected) | From the record, not muted |
| Limit type | Option 1 | Option 2 if the record has a duration, else option 1 |
| Minutes | Empty | From the record, no auto-focus |
| Accordions | Closed | Open when they hold values |
| Reasons & decision | Empty | From the record |

### 4.2 Changing the action type (create)

- Selecting the current type does nothing.
- Selecting the other type **resets** to that type's defaults: number input, chips, search results and selected restriction are cleared; dates return to today / tomorrow (muted); limit type → option 1; minutes, days, hours and devices cleared; accordions closed; **all errors cleared**. (This is the action type, permit ↔ restriction. Switching the *limit* type inside a restriction keeps the block – §4.9.)
- **Kept:** reason, details, approver, file.

### 4.3 Permit – searching a number

- **Search button enabled** when the input is not blank **and** it is not the number already searched (compared after normalization) – unless the save returned `409 CONFLICT`, which makes the earlier results outdated (§6.3).
- **Enter** in the field searches, when the button is enabled.
- **On search:**
  1. Normalize the input. Empty → nothing happens.
  2. Invalid → phone error `"מספר טלפון לא תקין"` (Invalid phone number); no lookup.
  3. Valid → run the lookup; remember the number; clear the phone and restriction errors.
  4. **0 results** → the no-results card. **1 result** → selected automatically (§4.5). **2+ results** → the picker opens with nothing selected.
- **Editing the input after a search** (any keystroke): clears the results, the selected restriction and the remembered number; hides the picker and blocks 1–3; clears the phone and restriction errors. Reasons & decision values are kept; the permit details are re-initialized on the next selection.
- **Production addition:** announce the lookup result (the hint or the no-results text) in a polite live region, so screen-reader users know the search finished.

### 4.4 Permit – picker states

| State | Title | Hint | Cards shown | Heading button | Choose row (§3.2.1) |
|---|---|---|---|---|---|
| 1 result (auto-selected) | `"ההגבלה שעליה יחול ההיתר"` (The restriction the permit will apply to) | `"זו ההגבלה היחידה על המספר, ולכן נבחרה"` (This is the only restriction on the number, so it was selected; decided 2026-10-21) | The one card, selected | – | – |
| 2+ results, none selected | `"בחירת ההגבלה שעליה יחול ההיתר"` (Choosing the restriction the permit will apply to; decided 2026-10-21) | `"נמצאו {n} הגבלות על המספר"` (Found {n} restrictions on the number; decided 2026-10-21) | All | – | `"בחירה"` on every card |
| 2+ results, one selected | `"ההגבלה שעליה יחול ההיתר"` | – | **Only the selected card** | `"החלפה"` | – |
| 2+ results, reopened with `"החלפה"` | `"בחירת ההגבלה שעליה יחול ההיתר"` | `"נמצאו {n} הגבלות על המספר"` | All | `"ביטול"` – back to the current selection, nothing changes | `"בחירה"`, and `"נבחרה"` on the current one |

- Card order: national → institute → trainee, then start date ascending ([overview §2.7](04_number_restriction_overview.md#27-which-restrictions-the-permit-lookup-returns)).
- The existing-permits line is information only; it does not block creating another permit ([OQ-12](../../pending-decisions.md#oq-12)).

### 4.5 Permit – selecting a restriction

- `"בחירה"` on a card selects it and collapses the list to that card; focus moves to the picker title, so screen-reader users know the choice was made.
- **`"ביטול"` after `"החלפה"`** only collapses the list back to the current card; nothing is reset.
- **Choosing a different card (or the first selection):**
  - Start date = the later of today and the restriction's start; end date = the restriction's end; dates are not muted.
  - Limit type → `"היתר מלא"`; minutes cleared; days, hours and devices cleared; accordions closed.
  - Errors cleared: restriction, dates, duration, days, hours, devices.
  - The duration floor follows the chosen restriction (§4.9).
  - Reasons & decision are not touched.
  - Blocks 1–3 appear.

### 4.6 `"הגבלת המספר"` (from the no-results card)

- Switches the action type to `"הגבלה למספר"` (with the reset of §4.2 – reason, details, approver and file kept) and adds the searched number as the first chip. The input is empty.

### 4.7 Restriction – numbers

- **`"הוספה"` enabled** when the input is not blank. **Enter** adds.
- **On add:** normalize. Invalid → `"מספר טלפון לא תקין"`. Already a chip → `"המספר כבר נוסף"` (Number already added). Otherwise add a chip and clear the input.
- Typing clears the phone error. A chip's X removes it.
- **On submit, a number still in the input** is added automatically when valid (skipped silently if it is already a chip); when invalid → `"מספר טלפון לא תקין"`.

### 4.8 Dates

| Record | Start picker | End picker |
|---|---|---|
| Permit (create and edit) | `min` = restriction start, `max` = restriction end | `min` = chosen start (or restriction start), `max` = restriction end |
| Restriction | No limits | `min` = start |

- A permit's start can be earlier than today, as long as it is inside the restriction ([OQ-14](../../pending-decisions.md#oq-14)).
- Changing either date clears the dates error.

### 4.9 Limit type, minutes, accordions

Same behavior as the trainee form ([03 form §4.3–4.5](../03-trainee-restriction/03_trainee_restriction_form.md#43-type-selector)) – in a restriction the block is identical in both limit types, and switching the limit type keeps its values and summaries. This form adds the **hours row**:

| Row | Value |
|---|---|
| `"שעות"` | If a start **or** end time is set: `"{start}-{end}"` (LTR), with `"--:--"` for a missing side, e.g. `16:00---:--`. Otherwise `"כל היום"` when open by default, else `"לא הוגדרו"` |

- **Open by default** in a restriction = at least one day is selected, **or** both hours are set, **or** at least one device is selected ([03 overview §3.2](../03-trainee-restriction/03_trainee_restriction_overview.md#32-open-by-default-rule)).
- Changing or clearing either time clears the hours error.

Differences for a **permit**:

- Option labels and hints are the permit ones.
- Accordion summaries are always "open by default": unset days → `"כל הימים"`, unset hours → `"כל היום"`, unset devices → `"כל המכשירים"` (never `"לא הוגדרו"`), and the empty days and devices fields show the same texts.
- **Duration floor** (decided 2026-12-15, [overview §2.3](04_number_restriction_overview.md#23-permit-rules)): when the selected restriction is a duration restriction of X minutes, `"היתר מלא"` is always allowed, and `"היתר עם הגבלת משך"` accepts only a value greater than X and up to 120. The hint under the DurationField says so (§3.4), and submit checks it (§5). When the restriction is a full one there is no floor and no hint. In edit mode the floor comes from the permit's restriction as it is now.

### 4.10 Submit (`"שמירה"`)

| Situation | Checks |
|---|---|
| Create permit, no search yet | Phone error `"יש להזין מספר ולחפש"` (Enter a number and search). Nothing else is checked |
| Create permit, search returned 0 | Phone error `"יש להזין מספר מוגבל ולחפש"` (Enter a restricted number and search). Nothing else is checked |
| Create permit, results but none selected | Restriction error `"יש לבחור הגבלה"` (Choose a restriction). Nothing else is checked |
| Create permit, restriction selected | All rules in §5. If the picker was reopened with `"החלפה"`, it first collapses back to the selected card, so blocks 1–3 are visible again |
| Create restriction | Pending input (§4.7), at least one number, all rules in §5 |
| Edit | All rules in §5 (no number or restriction checks) |

- An hours error opens the hours accordion.
- **Success:** a permit creates one record; a restriction creates **one record per number** with the same values. Then go one step back to the history list with the first saved record open.
- **Production addition:** after a failed submit, scroll to and focus the first field with an error.

### 4.11 Create based on an ended record

As in [00 §4.2](../00_foundations.md) – details from the record (the reason starts empty – the server does not return it); dates, approver and file new. Per type:

- **Restriction:** type `"הגבלה למספר"`, the number as the first chip (more can be added), limit type, minutes, days, hours and devices from the record. Dates today / tomorrow, muted.
- **Permit:** type `"היתר למספר"`, the number in the search field, and **the search runs immediately**. When the results arrive: if the restriction the ended permit relied on is among them, it is selected; otherwise the usual 0 / 1 / several behavior (§4.3). Whenever a restriction is selected, the permit's limit type, minutes, days, hours and devices are applied (instead of the reset of §4.5); the dates follow the restriction as usual. A copied duration that is not longer than the selected duration restriction's is reported on submit, like any other (§5). Changing the action type drops the copied terms.

---

## 5. Validation

| Slot | Rule | Message | When checked | Cleared when |
|---|---|---|---|---|
| Phone | Valid format | `"מספר טלפון לא תקין"` | On search, on add, on submit (pending input – create restriction only) | Input changes |
| Phone | Not already a chip (restriction) | `"המספר כבר נוסף"` | On add | Input changes |
| Phone | At least one number (create restriction) | `"יש להוסיף לפחות מספר אחד"` (Add at least one number) | Submit | Input changes |
| Phone | A search was run (create permit) | `"יש להזין מספר ולחפש"` | Submit | Input changes; a search runs |
| Phone | The search found restrictions (create permit) | `"יש להזין מספר מוגבל ולחפש"` | Submit | Input changes; a search runs |
| Restriction | One restriction selected (create permit) | `"יש לבחור הגבלה"` | Submit | A restriction is selected; input changes; a search runs |
| Dates | Both dates present | `"יש לבחור תאריך התחלה ותאריך סיום"` | Submit | Either date changes; a restriction is selected |
| Dates | End ≥ start | `"תאריך הסיום לא יכול להיות לפני תאריך ההתחלה"` | Submit | Same |
| Dates | Permit dates inside the restriction | `"תאריכי ההיתר צריכים להיות בתוך תקופת ההגבלה: {DD/MM/YY-DD/MM/YY}"` (Permit dates need to be within the restriction's period; decided 2026-10-21) | Submit | Same |
| Duration | With option 2: whole number 1–120 | `"יש להזין מספר דקות שלם בין 1 ל-120"` | Submit | Minutes change; limit type changes; a restriction is selected |
| Duration | Permit with option 2, on a duration restriction of X minutes: longer than X (§4.9) | `"משך ההיתר צריך להיות ארוך ממשך ההגבלה: X דק׳"` (The permit's duration needs to be longer than the restriction's) **(proposed)** | Submit | Same |
| Hours | Both or none | `"יש לבחור שעת התחלה ושעת סיום"` | Submit (opens accordion) | Either time changes; a restriction is selected |
| Hours | End > start | `"שעת הסיום חייבת להיות אחרי שעת ההתחלה"` | Submit (opens accordion) | Same |
| Reason | A reason is chosen (decided 2026-10-19, [00 §4.3](../00_foundations.md)) | `"יש לבחור סיבה"` **(proposed)** | Submit | A reason is chosen |
| Details | Not empty (spaces only count as empty), [00 §4.3](../00_foundations.md) | `"יש להזין פירוט"` **(proposed)** | Submit | The details change |
| Approver | An approver is chosen | `"יש לבחור גורם מאשר"` **(proposed)** | Submit | An approver is chosen |
| File | One file attached | `"יש לצרף קובץ"` | Submit | A file is picked |

- Changing the action type clears all errors.
- Only one message per slot (first failing rule, in table order).
- Days and devices have no rules: a window that covers the whole restriction, and days that do not occur in the date range, are allowed ([03 overview §2.4](../03-trainee-restriction/03_trainee_restriction_overview.md)).

---

## 6. Data & API (`phone-exceptions.schema.ts`)

### 6.1 Field mapping (Separate Payloads for Restriction vs. Permit)

The names are the service's (`PhoneExceptionsController`, 2026-11-09). An update sends `idntPrevious` only: the trainee, the number and the source restriction are taken on the server from the previous record.

| Form Field | Restriction (`Create` / `UpdateTraineePhoneRestrictionRequest`) | Permit (`Create` / `UpdateTraineePhonePermitRequest`) |
|---|---|---|
| Trainee | `idntTraineeList: [traineeId]` (create) / `idntPrevious` (update) | `idntTraineeList: [traineeId]` + `idntInstitution` (create; the server checks that an institute-narrowed restriction applies) / `idntPrevious` (update) |
| Phone(s) | `phoneNumberList: PhoneString[]` (create); locked on update | Derived on the server from the restriction |
| Selected restriction | – | `idntAvivRestrictionNumber: number` (create); locked on update |
| Dates | `dateRestrictionStart`, `dateRestrictionEnd` | `datePermitStart`, `datePermitEnd` |
| Limit type + minutes | `numbDurationLimit: number \| null` | `numbDurationLimit: number \| null` |
| Days | `numbDayOfWeekList: number[]` – 1 = Sunday … 7 = Saturday, no duplicates; `[]` when none | `numbDayOfWeekList: number[]` |
| Hours | `timePermitStart: TimeString \| null`, `timePermitEnd: TimeString \| null` | `timePermitStart: TimeString \| null`, `timePermitEnd: TimeString \| null` |
| Devices | `idntDeviceList: number[]` | `idntDeviceList: number[]` |
| `"סיבה"` | `codeRestrictionReason: number` – accepted by the server, not stored yet ([pending-decisions](../../pending-decisions.md)) | `codePermitReason: number` – same |
| `"פירוט"` | `textRestrictionReason: string` | `textPermitReason: string` |
| `"גורם מאשר"`, `"צירוף קובץ"` | `idntUserApproval: number`, `textFile: string` (+ `textFileName`, display only) | same |

### 6.3 Server errors → form slots

The keys are the server's field names; the text is empty, and the form shows its generic text ([00 §7](../00_foundations.md)).

| `fieldErrors` key | Slot |
|---|---|
| `phoneNumberList` | Phone |
| `idntAvivRestrictionNumber` (400) | Restriction |
| `dateRestrictionStart`, `dateRestrictionEnd`, `datePermitStart`, `datePermitEnd` | Dates. The server returns `datePermitStart` when the permit's dates fall outside the restriction |
| `numbDurationLimit` | Duration. The server returns it also when a permit's duration is not longer than its duration restriction's |
| `numbDayOfWeekList` | Under the days accordion row (opens it) |
| `timePermitStart`, `timePermitEnd` | Hours (opens the accordion) |
| `idntDeviceList` | Under the devices accordion row (opens it) |
| `codeRestrictionReason`, `codePermitReason` | Reason |
| `textRestrictionReason`, `textPermitReason` | Details |
| `idntUserApproval` | Approver |
| `textFile` | File |
| A key whose slot is not shown (`idntTraineeList`, `idntInstitution`, `idntPrevious`; the locked number or restriction in edit; the restriction in a new restriction) | The general save error `"השמירה נכשלה. ניתן לנסות שוב"`, together with the errors of the shown slots |
| `409 CONFLICT` when creating a permit (`idntAvivRestrictionNumber`: the restriction ended, was replaced, or does not apply to the trainee) | Restriction slot: `"ההגבלה שנבחרה אינה פעילה עוד. יש לחפש שוב"` (The selected restriction is no longer active. Search again) **(proposed)**. The earlier results stay shown, and `"חיפוש"` is enabled again for the same number (decided 2026-10-19) |
| `409 CONFLICT` on an update (`idntPrevious`: the record was replaced or has ended; `idntAvivRestrictionNumber`: the permit's restriction has ended) | The general save error |

---

## 7. Loading & errors (proposed – not in the prototype)

| State | Behavior |
|---|---|
| Edit – loading / 404 | As in the trainee form ([03 form §7](../03-trainee-restriction/03_trainee_restriction_form.md#7-loading--errors-proposed--not-in-the-prototype)) |
| Searching | `"חיפוש"` disabled until the response arrives |
| Search failed | Phone slot: `"החיפוש נכשל. ניתן לנסות שוב"` (Search failed. You can try again; decided 2026-10-21); the input keeps its value and the button is enabled again |
| File upload, saving, save failure | As in the trainee form |

---

## 8. Desktop (Aviv's container ≥ 1024px)

The form opens as a layer over the history in the trainee drawer ([00 §4.4](../00_foundations.md#44-desktop-history-and-form-in-the-trainee-drawer), decided 2026-10-19). The title, blocks, behavior, validation and errors are those of §3–§7, with the desktop controls. The one exception is choosing the restriction of a new permit (§8.1).

- **Edit of an unavailable record** (replaced by a newer version, or ended) closes the layer and stays on the history. This is the desktop counterpart of the redirect in §2.
- **Close:** the back arrow `"חזרה ללא שמירה"` **(proposed)** and `"ביטול"` go back to the history without confirmation. Closing the whole drawer while the form has changes asks first ([02 §8.6](../02_child_actions.md)).

### 8.1 Choosing the restriction – radio cards

A desktop deviation from §3.2.1, decided by the user on 2026-10-19. On mobile a card is never chosen by accident while scrolling, which is why it has its separate "בחירה" row; with a mouse that risk does not exist.

- **Cards:** every restriction is a radio card that is clickable as a whole, and there is no "בחירה" row.
  - The card's title is the scope label. Under it come the restriction's type, the date range · details line, the restriction's permit window when it has one and, when there are any, the existing permits line (§3.2.1, lines 1–5).
  - The checked card has a `primary` frame.
  - The group is named by the picker title and described by its hint.
- **States:** the states, titles, hints and the `"החלפה"` / `"ביטול"` heading buttons are those of §4.4. Choosing collapses the list to the chosen card (§4.5).
- **Mouse:** a click chooses at once. Focus then moves to the picker title (§4.5).
- **Keyboard:** the arrows move between the cards and only mark one, so the user can go over all of them without the list collapsing. Choosing happens in one of two ways:
  - **Enter** chooses the marked card, and focus moves to the picker title.
  - **Leaving the list** (e.g. Tab) chooses the marked card, and focus stays where the user moved it.
- **Rendering:** all the cards render at once, with no incremental rendering. These lists are short (the restrictions on one number for one trainee), and arrow navigation needs every option.
