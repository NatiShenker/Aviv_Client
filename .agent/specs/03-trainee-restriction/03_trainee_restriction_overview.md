# 03 – Trainee restriction ("הגבלות לחניך") – Overview

Prototype sources: `client/pages/BlockList.tsx`, `client/pages/BlockForm.tsx`, `client/lib/restrictions.ts`.

Screens: [history.md](03_trainee_restriction_history.md) · [form.md](03_trainee_restriction_form.md)

---

## 1. Purpose

Limit **all** of one trainee's calls for a date range, regardless of the number dialed. A restriction either blocks calls or caps each call's duration, and it can hold one **permit window** – certain days of the week, certain devices – in which it does not apply.

---

## 2. Business rules

### 2.1 The principle

Decided 2026-12-15, for both restriction actions (03 and [04](../04-number-restriction/04_number_restriction_overview.md)):

- **Dates and call duration belong to the restriction.**
- **The fields inside a restriction define one permit window in which the restriction does not apply.** They are a permit inside the restriction, never "blocked days".
  - **Full restriction:** calls are allowed inside the window and blocked outside it.
  - **Duration restriction:** inside the window there is no duration cap; outside it every call is capped – and never blocked.
- **AND across fields, "any of them" inside a field.** The window is the chosen days **and** the chosen devices. Several values in one field mean any of them (Friday or Saturday). A field left empty does not narrow the window; with every field empty there is no window.
- **The fields are fixed per action** and identical in both restriction types:

| Action | Fields of the window |
|---|---|
| Trainee restriction (03) | Days, devices. **No hours** |
| Number restriction and number permit (04) | Days, hours, devices |

- **One record holds one window.** A second window for a trainee restriction is not built ([pending-decisions](../../pending-decisions.md)); for a number, another window is another permit.

Considered and rejected – do not reintroduce: a separate action for duration limits (with its own permission), OR logic between the fields of a duration restriction, the word "החרגות", and a DECODE table for the weekdays.

### 2.2 Limit type

Every restriction has one of two types, chosen with the "סוג ההגבלה" selector. Changing the type is allowed in edit mode too.

| Type | Label | Meaning | Stored as |
|---|---|---|---|
| Full | `"הגבלה מלאה"` | Calls are blocked, except inside the permit window | `numbDurationLimit = null` |
| Duration-limited | `"הגבלת משך שיחה"` | Every call is capped at a maximum duration, except inside the permit window, where there is no cap | `numbDurationLimit = 1…120` |

Until 2026-12-15 a duration restriction was read as "an all-day permit with a minutes cap, which hours and devices narrow". The same fields then opened calls in a full restriction and closed them in a duration restriction, so choosing a permitted device silently blocked every other device. That reading is gone: in both types the fields mean the same thing (§2.1).

### 2.3 Interpretation table

What the trainee can do during the restriction's date range:

| Type | Days | Devices | Result |
|---|---|---|---|
| Full | – | – | All calls blocked |
| Full | Friday | – | Calls allowed on Fridays, from any device, with no duration cap. Blocked on every other day |
| Full | – | Device A | Calls allowed from device A, on every day, with no duration cap. Blocked from every other device |
| Full | Friday | Device A | Calls allowed only on Fridays **and** only from device A. On a Friday from another device – blocked; from device A on another day – blocked |
| Duration (10) | – | – | Calls allowed on every day from any device, up to 10 minutes each |
| Duration (10) | Friday | – | On Fridays – no duration cap, from any device. On every other day – up to 10 minutes each |
| Duration (10) | – | Device A | From device A – no duration cap, on every day. From every other device – up to 10 minutes each |
| Duration (10) | Friday | Device A | On Fridays from device A – no duration cap. Every other call (another day, or another device) – up to 10 minutes. Nothing is blocked |

"Only from device A, **and** up to 10 minutes" is no longer one record: it takes a full restriction with a permit for device A, plus a duration restriction. How several restrictions on the same call combine is not decided ([pending-decisions](../../pending-decisions.md)).

### 2.4 Record rules

- Each save creates or updates **one record**, with one permit window.
- **Days** are days of the week – `numbDayOfWeekList`, 1 = Sunday … 7 = Saturday, the value stored as `NUMB_DAY_OF_WEEK` – and repeat in every week of the date range. They are constants in the client, not a DECODE table.
- **No validation of the window against the restriction** (decided 2026-12-15): a window that covers the whole restriction (for example all seven days) is allowed, and so are days that do not occur in the date range.
- **No hours:** the shared contract still carries `timePermitStart` / `timePermitEnd` (the number records use them), and this form always sends them as `null`. A record that was saved with hours before 2026-12-23 is shown and edited without them ([pending-decisions](../../pending-decisions.md)).
- Status: **active** while `dateEnd >= today`, otherwise **ended** ([OQ-01](../../pending-decisions.md#oq-01)). The server computes it (`isEnded`, by its own clock, at day level); the client only reads the flag.
- Records cannot be cancelled or deleted in this version ([OQ-02](../../pending-decisions.md#oq-02)).

---

## 3. Derived display values

Used by the history card ([history.md](03_trainee_restriction_history.md)) and by the accordion summaries in the form ([form.md](03_trainee_restriction_form.md)).

### 3.1 Type label

| `numbDurationLimit` | Label |
|---|---|
| `null` | `"הגבלה מלאה"` |
| X | `"הגבלת משך שיחה - עד X דק׳"` (the spaces in "עד X דק׳" are non-breaking) |

### 3.2 "Open by default" rule

The summary of a field of the window that has no value. A restriction is **open by default** when a permit window is set – at least one field of the window has a value. The restriction type does not matter (since 2026-12-15 a duration restriction is no longer open by itself), so the rule is the same in both types. A number permit is always open by default ([04 overview §3](../04-number-restriction/04_number_restriction_overview.md)).

| Field | Set | Not set, another field is set | Nothing in the window is set |
|---|---|---|---|
| Days | The day names in week order, joined with `", "` – e.g. `"ראשון, שלישי"` **(proposed)** | `"כל הימים"` (All days) | `"לא הוגדרו"` (Not set) |
| Hours (04 only) | `"HH:mm-HH:mm"` (LTR) | `"כל היום"` (All day) | `"לא הוגדרו"` |
| Devices | 1 device → its label; more → `"{n} מכשירים"` (there can be many) | `"כל המכשירים"` (All devices) | `"לא הוגדרו"` |

Examples (trainee restriction, either type): nothing set → `"לא הוגדרו"` / `"לא הוגדרו"`; Friday only → `"שישי"` / `"כל המכשירים"`; one device only → `"כל הימים"` / its label.

### 3.3 Permit window line

A saved record shows its window as **one line** (decided 2026-12-15): the parts in the form's row order – days, hours, devices – joined with `" · "`, e.g. `"שישי · טלפון משרד"`.

| Part | Shown |
|---|---|
| Days | Only when set – the days summary of §3.2 |
| Hours (04 only) | The range (LTR). With no hours: `"כל היום"` when the record is open by default (§3.2) – so always in a number permit, and in a restriction when another field is set |
| Devices | Only when set – the devices summary of §3.2 |
| Nothing (a restriction with no window) | `"לא הוגדר"` **(proposed)** |

Examples: trainee restriction with Friday and one device → `"שישי · {device}"`; with devices only → `"2 מכשירים"`; number restriction with Friday only → `"שישי · כל היום"`; number permit with nothing set → `"כל היום"`.

---

## 5. API

| Method & path | Request Schema | Response Schema | Used by |
|---|---|---|---|
| `POST TraineeRestrictions/GetTraineeRestrictions` | `GetTraineeRestrictionsRequest` (`idntTraineeList: [traineeId]`) | `GetTraineeRestrictionsResponse` (`records: TraineeRestrictionRecordDto[]`) | History & Edit cache |
| `POST TraineeRestrictions/CreateTraineeRestriction` | `CreateTraineeRestrictionRequest` (`idntTraineeList`, the dates, conditions, `textRestrictionReason`, `codeRestrictionReason`, `idntUserApproval`, `textFile`) | `CreateTraineeRestrictionResponse` (`MutationResultDto` – `createdIds`, one per trainee) | Form, create |
| `PUT TraineeRestrictions/UpdateTraineeRestriction` | `UpdateTraineeRestrictionRequest` (`idntPrevious` + the same fields; no trainee) | `UpdateTraineeRestrictionResponse` (`MutationResultDto` – the new id). 409 when the previous record was replaced or has ended | Form, edit |

The actions are those of `TraineeRestrictionsController` (`service-layer/`, 2026-11-09); the contract is `trainee-restrictions.schema.ts`.

The conditions (`PermittedCallConditionsDto` / `PermittedCallConditionsInput`, `common.schema.ts`) are `numbDurationLimit` and the permit window: `numbDayOfWeekList`, `timePermitStart` / `timePermitEnd` (always `null` here) and `idntDeviceList`. `numbDayOfWeekList` exists in the client, the mock, the service and the procedures since 2026-12-23 (server decisions: section W of `service-layer/docs/number-restrictions/decisions.md`). The service still accepts hours for a trainee restriction; the client always sends them as `null`. The server side has not been run against a database yet ([pending-decisions](../../pending-decisions.md)).
