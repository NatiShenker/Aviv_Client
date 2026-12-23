# 03 – Trainee restriction – Form

Prototype source: `client/pages/BlockForm.tsx`. Business rules and model: [overview.md](03_trainee_restriction_overview.md). Pattern: [00 §4.2](../00_foundations.md#42-form-screen).

---

## 1. Purpose & entry points

- Create a new trainee restriction, or edit an existing one.
- **Create:** `"הוספת הגבלה"` on the history screen.
- **Edit:** `"עריכה"` inside an open history card (active or future records only).
- **Create based on an ended record:** `"יצירת הגבלה דומה"` inside an open card of an ended record (§4.9).

---

## 2. Route & parameters

- **Presentation:** a full-screen form sheet over the history screen ([00 §2.4](../00_foundations.md)). The route opens and closes it, so browser back closes it too. Close goes one step back in history ([00 §3.1](../00_foundations.md)).

| Mode | Route | Notes |
|---|---|---|
| Create | `/trainee/:traineeId/trainee-restriction/new` | |
| Create based on | `/trainee/:traineeId/trainee-restriction/new?basedOn={recordId}` | The source is taken from the loaded history; the form waits for it. Not found → a plain create form |
| Edit | `/trainee/:traineeId/trainee-restriction/:recordId/edit` | The record is taken by ID from the history that is already loaded; the form opens only when it exists and has not ended. Unknown ID (e.g. a record replaced by a newer version) or an ended record → redirect to `/trainee/:traineeId/trainee-restriction` (replace). A direct URL starts at the app start ([00 §1](../00_foundations.md)) |

---

## 3. Layout

Top to bottom. Spacing: 24px from header to the first block; 16px from a block title to its first item; 8px between a FieldIntro and its inputs.

### 3.1 Header

FormHeader – title `"הגבלה חדשה"` (create) or `"עריכת הגבלה"` (Edit restriction); close X (aria-label `"סגירה ללא שמירה"`) → history list.

### 3.2 Block 1 – `"פרטי ההגבלה"` (Restriction details)

What, then when – the same order in every action form (decided 2026-10-18):

1. **LimitTypeSelector – restriction**, see [00 §3.9](../00_foundations.md): title `"סוג ההגבלה"` (Restriction type) and stacked options, each with its description; DurationField; ErrorText – duration.
2. **FieldIntro** `"טווח תאריכים"` (Date range), with no description line (removed 2026-10-21), 16px below.
3. **Date pair** (PickerInput × 2): start (label `"תאריך התחלה"`), end (label `"תאריך סיום"`, `min` = start date). Placeholder `"--/--/--"`.
4. ErrorText – dates.

### 3.3 Block 2 – `"היתר בתוך ההגבלה"` (Permit inside the restriction)

The permit window: where the restriction does not apply ([overview §2.1](03_trainee_restriction_overview.md)). Title decided 2026-12-15 (it was "שעות ומכשירים"). The block is **identical in both restriction types**. There is no hint line under the title, no summary sentence and no result rows ([00 §3.10](../00_foundations.md)).

1. **ConditionAccordion `"ימים"`** (Days), 16px below the title:
   - Row summary: see §4.5.
   - Content: NativeMultiSelect `"ימים"` (Days) with the seven days of the week, Sunday to Saturday – the same control as the devices ([00 §3.12](../00_foundations.md)). With nothing selected the field shows the same text as the row summary.
2. **ConditionAccordion `"מכשירים"`** (Devices):
   - Row summary: see §4.5.
   - Content: NativeMultiSelect `"מכשירים"` (Devices) with the devices list, with no hint line (removed 2026-10-21). With nothing selected the field shows the same text as the row summary ([00 §3.12](../00_foundations.md), §4.5).

There is **no hours row** in this form (decided 2026-12-15): at the trainee level a permit is by days, not by hours. The number form has all three rows ([04 form §3.5](../04-number-restriction/04_number_restriction_form.md)).

### 3.4 Block 3 – `"סיבות ואישורים"` (Reasons and approvals)

As in [00 §4.3](../00_foundations.md#43-reasons--decision-block), with the trainee-restriction reasons list ([00 §6](../00_foundations.md#6-lookup-lists--external-sources)). Reason and approver are required here. The approver field (MFE + selected-approver card with `"החלפה"`) and the file field (`IpsFileUpload` + attached-file row) are described in 00 §4.3.

- **Edit:** the server does not return the reason (it is accepted but not stored yet – [pending-decisions](../../pending-decisions.md), 2026-11-09), so the select starts empty and the user chooses again.

### 3.5 Footer

StickyActionBar, two columns: outline `"ביטול"` (closes without saving) and primary submit `"שמירה"` – the same in every form ([OQ-17](../../pending-decisions.md#oq-17), closed 2026-10-18).

---

## 4. Behavior & states

### 4.1 Initial state

| Item | Create | Edit |
|---|---|---|
| Title | `"הגבלה חדשה"` | `"עריכת הגבלה"` |
| Dates | Today / tomorrow, **muted** | From the record, not muted |
| Type | `"הגבלה מלאה"` | `"הגבלת משך שיחה"` if the record has a duration, else `"הגבלה מלאה"` |
| Minutes | Empty | The record's minutes. **No auto-focus** |
| Days accordion | Closed, nothing selected | Open if the record has at least one day |
| Devices accordion | Closed, nothing selected | Open if the record has at least one device |
| Reasons & decision | Empty | From the record |
| Errors | None | None |

The screen scrolls to the top on open.

### 4.2 Dates

- A muted default date turns to normal color once the user changes it.
- The end-date picker cannot go before the start date (`min`). The start date has no minimum ([OQ-14](../../pending-decisions.md#oq-14)).
- Start = end is allowed (one-day restriction).
- Changing either date clears the dates error.

### 4.3 Type selector

- Switching to `"הגבלת משך שיחה"`: the DurationField fades in and receives focus. Each option shows its own description all the time.
- Switching back to `"הגבלה מלאה"`: the field hides; its value is kept in case the user switches again, but the record is saved **without** a duration.
- **The permit block does not react to the type** (decided 2026-12-15): its values stay, and its summaries do not change. (Until then, choosing the duration type turned both summaries to "כל…".)
- Changing the type clears the duration error.
- Changing the type is allowed in edit mode too.

### 4.5 Days and devices accordions

**Row summaries** (update live):

| Row | Value |
|---|---|
| `"ימים"` | The names of the selected days in week order, joined with `", "` (e.g. `"שישי, שבת"`) **(proposed)**; none → `"כל הימים"` when open by default, else `"לא הוגדרו"` |
| `"מכשירים"` | 1 device → its label; 2+ → `"{n} מכשירים"`; none → `"כל המכשירים"` when open by default, else `"לא הוגדרו"` |

With nothing selected, each field shows the same text as its row (decided 2026-10-21).

**Open by default** (in the form) = at least one day is selected, **or** at least one device is selected – the same in both restriction types ([overview §3.2](03_trainee_restriction_overview.md#32-open-by-default-rule)). So both rows read `"לא הוגדרו"` until the first choice, and then the other row reads "כל…".

**Content behavior:**

- Both fields start empty; the user picks what is inside the window.
- The days need no loading: they are constants in the client ([00 §3.12](../00_foundations.md)).

### 4.7 Submit (`"שמירה"`)

1. Run all rules in §5 and show every error at once.
2. If there are errors, stop (nothing is saved).
3. Otherwise build the input (`CreateTraineeRestrictionRequest` / `UpdateTraineeRestrictionRequest`): `numbDurationLimit` = the minutes when the type is `"הגבלת משך שיחה"`, else `null`; `numbDayOfWeekList` = the selected days (`[]` when none); `idntDeviceList` = the selected devices; `timePermitStart` / `timePermitEnd` = always `null`.
4. Create (`POST`) or update (`PUT`), then go one step back to the history list with the saved record open ([00 §4.2](../00_foundations.md)).

**Production addition:** after a failed submit, scroll to and focus the first field with an error.

### 4.8 Close

- The header X and `"ביטול"` go back to the history list without saving or confirming ([OQ-16](../../pending-decisions.md#oq-16)).

### 4.9 Create based on an ended record

As in [00 §4.2](../00_foundations.md): title `"הגבלה חדשה"`; type, minutes, days and devices from the record (accordions with values open); details from the record (the reason starts empty – the server does not return it); dates today / tomorrow, muted; approver and file empty. Saving creates a new record (`POST`); the ended record is not changed.

---

## 5. Validation

All rules run on submit.

| Slot | Rule | Message | Cleared when |
|---|---|---|---|
| Dates | Both dates present | `"יש לבחור תאריך התחלה ותאריך סיום"` (Pick a start date and an end date) | Either date changes |
| Dates | End date ≥ start date | `"תאריך הסיום לא יכול להיות לפני תאריך ההתחלה"` (End date can't be before start date) | Either date changes |
| Duration | Only with `"הגבלת משך שיחה"`: whole number 1–120 | `"יש להזין מספר דקות שלם בין 1 ל-120"` (Enter a whole number of minutes between 1 and 120) | Minutes change, or the type changes |
| Reason | A reason is chosen (sent as `codeRestrictionReason`, [00 §4.3](../00_foundations.md)) | `"יש לבחור סיבה"` **(proposed)** | A reason is chosen |
| Details | Not empty (spaces only count as empty) | `"יש להזין פירוט"` **(proposed)** | The details change |
| Approver | An approver is chosen | `"יש לבחור גורם מאשר"` **(proposed)** | An approver is chosen |
| File | One file attached | `"יש לצרף קובץ"` (A file must be attached) | A file is attached |

Only one message per slot is shown (the first failing rule). Days and devices have no rules: a window that covers the whole restriction (all seven days) and days that do not occur in the date range are both allowed (decided 2026-12-15). Details and approver are required (decided 2026-10-18), and so is the reason (decided 2026-10-19); together they close [OQ-15](../../pending-decisions.md#oq-15).

---

## 6. Data & API (`trainee-restrictions.schema.ts`)

### 6.1 Field mapping

The names are the service's (`TraineeRestrictionsController`, 2026-11-09).

| Form field | Schema field (`CreateTraineeRestrictionRequest` / `UpdateTraineeRestrictionRequest`) |
|---|---|
| Trainee | `idntTraineeList: [traineeId]` (create). Update sends `idntPrevious: number` only – the server takes the trainee from the previous record |
| Start / end date | `dateRestrictionStart` / `dateRestrictionEnd` (`ISODateString`) |
| Type + minutes | `numbDurationLimit: number \| null` (`null` for `"הגבלה מלאה"`) |
| Days | `numbDayOfWeekList: number[]` – 1 = Sunday … 7 = Saturday, no duplicates; `[]` when none |
| Devices | `idntDeviceList: number[]` |
| – (no field) | `timePermitStart`, `timePermitEnd` – part of the shared contract, always `null` from this form |
| `"סיבה"` | `codeRestrictionReason: number` – accepted by the server, not stored yet ([pending-decisions](../../pending-decisions.md)) |
| `"פירוט"` | `textRestrictionReason: string` |
| `"גורם מאשר"` | `idntUserApproval: number` (selected via 3rd-party Approver MFE) |
| `"צירוף קובץ"` | `textFile: string` (the SharePoint path from the upload) + `textFileName: string` (display only) |

### 6.3 Server errors → form slots

The keys are the server's field names; the text is empty, and the form shows its generic text ([00 §7](../00_foundations.md)).

| `fieldErrors` key | Slot |
|---|---|
| `dateRestrictionStart`, `dateRestrictionEnd` | Dates |
| `numbDurationLimit` | Duration |
| `numbDayOfWeekList` | Shown under the days accordion row (opens it) |
| `idntDeviceList` | Shown under the devices accordion row (opens it) |
| `timePermitStart`, `timePermitEnd` (no visible field) | The general save error |
| `codeRestrictionReason` | Reason |
| `textRestrictionReason` | Details |
| `idntUserApproval` | Approver |
| `textFile` | File |
| `idntTraineeList`, `idntPrevious` (no visible field) | The general save error |
| `409 CONFLICT` with `idntPrevious` (the record was replaced or has ended since the history loaded) | The general save error |

---

## 7. Loading & errors (proposed – not in the prototype)

| State | Behavior |
|---|---|
| Edit – loading the record | The form opens only once the history has loaded and the record is found in it (§2); until then the history shows its own loading state |
| Edit – 404 | Redirect to the history list |
| Lookups failed | Under the field: `"לא ניתן לטעון את רשימת הסיבות"` / `"לא ניתן לטעון את המכשירים"` **(proposed)** + `"טעינה מחדש"` (decided 2026-10-21). The reason is required, so saving waits for the reasons list |
| File uploading | The field shows the file name; submit waits for the upload to finish |
| File upload failed | The field clears; file slot shows `"העלאת הקובץ נכשלה. ניתן לנסות שוב"` (File upload failed. You can try again; decided 2026-10-21) |
| Saving | Submit button disabled until the response arrives (prevents double save) |
| Save failed – 400 | Map `fieldErrors` to slots (§6.3) |
| Save failed – other | ErrorText above the submit button inside the footer: `"השמירה נכשלה. ניתן לנסות שוב"` (Saving failed. You can try again; decided 2026-10-21); all values stay |

---

## 8. Desktop (Aviv's container ≥ 1024px)

The form opens as a layer over the history in the trainee drawer ([00 §4.4](../00_foundations.md#44-desktop-history-and-form-in-the-trainee-drawer), decided 2026-10-19). The title, blocks, initial state, behavior, validation and errors are those of §3–§7, with the desktop controls.

- **Edit of an unavailable record** (replaced by a newer version, or ended) closes the layer and stays on the history. This is the desktop counterpart of the redirect in §2.
- **Close:** the back arrow `"חזרה ללא שמירה"` **(proposed)** and `"ביטול"` go back to the history without confirmation (§4.8). Closing the whole drawer while the form has changes asks first ([02 §8.6](../02_child_actions.md)).

---

## 9. Acceptance criteria

1. **Given** create mode, **then** the title is `"הגבלה חדשה"`, the type selector comes before the dates, the dates are today and tomorrow in gray, the type is `"הגבלה מלאה"` (its description `"השיחות חסומות, למעט בהיתר שיוגדר למטה"`, the other option's `"כל שיחה מוגבלת במשך, למעט בהיתר שיוגדר למטה"`), block 2 is titled `"היתר בתוך ההגבלה"` with no hint, its rows are `"ימים"` and `"מכשירים"` (no hours row), and both are closed showing `"לא הוגדרו"`; opened, each empty field shows `"לא הוגדרו"` too.
2. **When** the user selects `"הגבלת משך שיחה"`, **then** the minutes field appears and is focused, and the permit block does not change: both summaries still read `"לא הוגדרו"`.
3. **Given** `"הגבלת משך שיחה"` with empty minutes, **when** the user saves, **then** `"יש להזין מספר דקות שלם בין 1 ל-120"` is shown and nothing is saved.
4. **Given** minutes `"0"` or `"121"`, **when** the user saves, **then** the same duration error is shown.
5. **When** the user types letters in the minutes field, **then** they do not appear.
6. **Given** minutes `"15"`, **when** the user switches to `"הגבלה מלאה"` and back, **then** `"15"` is still there.
7. **Given** minutes `"15"` and type `"הגבלה מלאה"`, **when** saved, **then** the record has no duration and its card title shows `"הגבלה מלאה"`.
8. **Given** either restriction type, **when** the user selects Friday in the days field, **then** the days summary shows `"שישי"` and the devices summary – and the empty devices field – change from `"לא הוגדרו"` to `"כל המכשירים"`.
9. **Given** Saturday and then Friday are selected, **then** the days summary shows `"שישי, שבת"` – in week order, whatever the order of selection.
10. **Given** Friday and one device are selected, **when** the user switches the type to `"הגבלת משך שיחה"` and back, **then** both selections and both summaries stay as they were.
11. **Given** only a device is selected, **then** the days summary – and the empty days field – show `"כל הימים"`.
12. **When** the user selects one device, **then** the devices summary shows its name; with two devices it shows `"2 מכשירים"`.
13. **Given** no file, **when** the user saves, **then** `"יש לצרף קובץ"` is shown; **when** a file is picked, **then** the error disappears and the file name is shown.
14. **Given** an end date before the start date (possible only by editing the start date afterwards), **when** saved, **then** `"תאריך הסיום לא יכול להיות לפני תאריך ההתחלה"` is shown.
15. **Given** a valid form, **when** the user saves, **then** the history list opens with the new record open and its details match the form.
16. **Given** edit of a record with 15 minutes and the days Friday and Saturday, **then** the title is `"עריכת הגבלה"`, the type is `"הגבלת משך שיחה"`, the minutes show `15` without focus, the days accordion is open and the devices accordion is closed (its summary reads `"כל המכשירים"`).
17. **When** the user taps the header X or `"ביטול"`, **then** the history list opens and nothing is saved.
18. **Given** an edit URL for an unknown record, **then** the user is redirected to the history list.
19. **Given** a valid form with Friday selected and no device, **when** the user saves, **then** the request carries `numbDayOfWeekList: [6]`, an empty `idntDeviceList` and `null` hours, and the saved card shows `"היתר"` – `"שישי"`.
20. **Given** all seven days are selected, **when** the user saves, **then** the record is saved (no validation of the window against the restriction).
