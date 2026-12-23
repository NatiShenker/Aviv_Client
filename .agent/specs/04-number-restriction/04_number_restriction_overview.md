# 04 – Number restriction / permit ("הגבלות והיתרים למספר") – Overview

Prototype sources: `client/pages/ExceptionList.tsx`, `client/pages/ExceptionForm.tsx`, `client/lib/restrictions.ts`.

Screens: [history.md](04_number_restriction_history.md) · [form.md](04_number_restriction_form.md)

---

## 1. Purpose

Manage calls between one trainee and **specific phone numbers**:

- **Restrict** numbers for this trainee (`"הגבלה למספר"`), or
- **Permit** a number that is already restricted (`"היתר למספר"`) – by a national or institute restriction from "חוסאם", or by a restriction created here for this trainee.

---

## 2. Business rules

### 2.1 Two record types

| Type | Label (full; decided 2026-10-21) | Tag in list | What it does |
|---|---|---|---|
| `restriction` | `"הגבלה למספר"` (Number restriction) | `"הגבלה"` | Restricts calls to one number for this trainee |
| `permit` | `"היתר למספר"` (Number permit) | `"היתר"` | Opens calls to a restricted number for this trainee, within one restriction |

Every permit and every restriction is a **separate record** in the history list.

### 2.2 Restriction scopes

| Scope | Label | Source | Applies to |
|---|---|---|---|
| `national` | `"הגבלה ארצית"` (National restriction) | "חוסאם" | Every trainee in every institute |
| `institute` | `"הגבלת פנימייה – {institute}"` (Institute restriction – …) | "חוסאם" | Every trainee of that institute |
| `trainee` | `"הגבלה לחניך"` (Trainee restriction) | A `restriction` record created in this feature | This trainee only |

The scope is a display derivation (2026-11-09): the server returns `sourceRestriction.codeRestrictionScope` – the `DECODE` value as is, `1` general / `2` trainee (`RESTRICTION_SCOPE_CODE`) – and `institutes`; `1` with no institutes → `national`, `1` with institutes → `institute`, `2` → `trainee`.

### 2.3 Permit rules

- **A permit always relies on one specific restriction.** The user finds it by entering the full number and choosing among the restrictions that apply to this trainee.
- **One number per permit.**
- **Dates must be inside the restriction's period.** Default: from the later of today and the restriction's start, to the restriction's end.
- **Several permits on the same restriction are allowed** (e.g. 08:00–09:00 and 18:00–19:00). Each is a separate record – this is how a number gets more than one window. Overlaps are not checked ([OQ-12](../../pending-decisions.md#oq-12)).
- **Duration, against a duration restriction** (decided 2026-12-15): when the restriction the permit relies on is a duration restriction of X minutes, `"היתר מלא"` is always allowed, and `"היתר עם הגבלת משך"` accepts only a value **greater than X** and up to 120 – a permit that is not more generous than its restriction permits nothing. A full restriction puts no bound on the permit's duration. It works like the dates: a short explanation next to the field, an error on save, and the same check on the server (400 `numbDurationLimit`). Updating the restriction itself is not checked against its permits – also like the dates.
- On `GET`, the permit includes `sourceRestriction: SourceRestrictionSummaryDto` (resolved via SQL `JOIN` to `AVIV_RESTRICTION_NUMBER` + `AVIV_INSTITUTES_RESTRICTION_NUMBER`) for display ([OQ-11](../../pending-decisions.md#oq-11)); its `existingTraineePermits` are filled in the lookup only.
- **The summary carries the restriction's own conditions** (2026-12-23; `SourceRestrictionSummaryDto extends PermittedCallConditionsDto`): `numbDurationLimit` and the restriction's permit window (`numbDayOfWeekList`, `timePermitStart` / `timePermitEnd`, `idntDeviceList`). They are shown wherever the restriction is shown to the user who writes the permit, and the duration is the floor above. A general restriction from "חוסאם" has no duration and no window – `null` and empty lists – so it is always a full restriction.
- Type, number and restriction cannot be changed after creation; an update sends `idntPrevious` only, and the server takes them from the previous record.
- When a trainee's number restriction is updated, the server creates a new parent row and **re-points the trainee's active permits to it** (server decision D-1), so the permits stay attached to the restriction's current version.

### 2.4 Restriction rules

- At creation the user can enter **several numbers**. Each number becomes a **separate restriction record** with the same dates, conditions and decision.
- After creation, each record is edited on its own; the number cannot be changed.
- A restriction created here appears in this trainee's permit lookup with scope `"הגבלה לחניך"` while it has not ended.

### 2.6 Interpretation

The fields are the same in a restriction and in a permit – days, hours, devices – and combine the same way: AND across fields, "any of them" inside a field ([03 overview §2.1](../03-trainee-restriction/03_trainee_restriction_overview.md#21-the-principle), decided 2026-12-15). Hours are both set or both empty; the end must be after the start on the same day ([OQ-13](../../pending-decisions.md#oq-13)). The hours apply on each of the chosen days.

**Restriction** – the same model as the trainee restriction ([03 overview §2.3](../03-trainee-restriction/03_trainee_restriction_overview.md#23-interpretation-table)), with hours as well, and for calls to this number only. The fields define the **one window in which the restriction does not apply**:

| Type | Days | Hours | Devices | Result, for calls to the number |
|---|---|---|---|---|
| Full | – | – | – | Blocked |
| Full | – | 16:00–18:00 | – | Allowed 16:00–18:00, on every day, from any device. Blocked the rest of the day |
| Full | Friday | 16:00–18:00 | Device A | Allowed only on Fridays 16:00–18:00 from device A. Blocked at any other time or from any other device |
| Duration (10) | – | – | – | Allowed, up to 10 minutes per call |
| Duration (10) | – | – | Device A | From device A – no duration cap. From every other device – up to 10 minutes per call |
| Duration (10) | Friday | 16:00–18:00 | Device A | On Fridays 16:00–18:00 from device A – no duration cap. Every other call – up to 10 minutes. Nothing is blocked |

**Permit** – calls to the number during the permit's dates. The fields are the **conditions in which the permit applies**; outside them, and outside the permit's dates, the restriction applies:

| Type | Days | Hours | Devices | Result |
|---|---|---|---|---|
| Full permit | – | – | – | Open on every day, all day, from any device, no duration cap |
| Full permit | – | 16:00–19:00 | – | Open only 16:00–19:00, on every day |
| Full permit | Friday | – | Device A | Open only on Fridays from device A, all day |
| Duration (15) | – | – | – | Open, up to 15 minutes per call |
| Duration (15) | Friday | 16:00–19:00 | Device A | Open only on Fridays 16:00–19:00 from device A, up to 15 minutes per call |

A permit with a duration on a duration restriction must be longer than the restriction (§2.3).

### 2.7 Which restrictions the permit lookup returns

For a given trainee and a full, valid number:

1. **National** restrictions on the number.
2. **Institute** restrictions on the number for **the trainee's institute** only.
3. **Trainee** restrictions on the number created for **this trainee**.

Only restrictions that have **not ended** (`endDate >= today`), including future ones. Sorted by scope (national → institute → trainee), then by start date ascending.

Each result also carries **this trainee's existing permits** on it that have not ended – shown to help the user avoid duplicates.

### 2.8 Status

Active while `dateEnd >= today`, else ended ([OQ-01](../../pending-decisions.md#oq-01)); the server computes it (`isEnded`, by its own clock, at day level). Label: `"פעיל"` / `"הסתיים"` for permits, `"פעילה"` / `"הסתיימה"` for restrictions.

---

## 3. Derived display values

| Value | Rule |
|---|---|
| Type label – restriction | `"הגבלה מלאה"` or `"הגבלת משך שיחה - עד X דק׳"` |
| Type label – permit | `"היתר מלא"` or `"היתר עם הגבלת משך - עד X דק׳"` |
| Days / hours / devices – restriction | Same "open by default" rule as [03 overview §3.2](../03-trainee-restriction/03_trainee_restriction_overview.md#32-open-by-default-rule), in both restriction types: `"לא הוגדרו"` while nothing in the window is set, "כל…" once another field is set |
| Days / hours / devices – permit | Always open by default: unset days → `"כל הימים"`, unset hours → `"כל היום"`, unset devices → `"כל המכשירים"` |
| Permit window line | One line, [03 overview §3.3](../03-trainee-restriction/03_trainee_restriction_overview.md#33-permit-window-line): days if any; hours – the range, or `"כל היום"` when open by default; devices if any. A restriction with no window → `"לא הוגדר"` **(proposed)**; a permit with no conditions → `"כל היום"` |
| Scope label | §2.2 |
| Source restriction type | The type label of the restriction a permit relies on, from its `numbDurationLimit`: `"הגבלה מלאה"` or `"הגבלת משך שיחה - עד X דק׳"`. Always shown (a general restriction is always full) |
| Source restriction window | Only when the restriction has a permit window: `"היתר בתוך ההגבלה: {its permit window line}"` |
| "On restriction" | `"{scope label} · {DD/MM/YY-DD/MM/YY}"`, and under it, each on its own line, the source restriction type and – when there is one – the source restriction window |
| Existing-permit summary | The permit's window line, then `"עד X דק׳"` if any, joined with `" · "` – e.g. `"שישי · 16:00-19:00 · עד 15 דק׳"`, `"כל היום · {device}"`. Several permits joined with `"; "` |

---

## 5. API (Separate Endpoints for Restrictions vs. Permits)

| Method & path | Request / Query Schema (`phone-exceptions.schema.ts`) | Response Schema | Used by |
|---|---|---|---|
| `POST PhoneExceptions/GetTraineePhoneRecords` | `GetTraineePhoneRecordsRequest` (`idntTraineeList: [traineeId]`) | `GetTraineePhoneRecordsResponse` (`records: TraineePhoneRecordDto[]`, `isPermit` tells the kinds apart) | History & Edit cache |
| `POST PhoneExceptions/LookupPhoneRestrictionsForPermit` | `LookupPhoneRestrictionsForPermitRequest` (`idntTrainee`, `idntInstitution`, `phoneNumberList: [phone]`) | `LookupPhoneRestrictionsForPermitResponse` (`results[]` per number, with the normalized `textPhoneNumber` and `activeRestrictions`: the not-ended national, institute and trainee restrictions for the phone + the trainee's existing permits) | Form, permit search (no lookup is needed in restriction mode) |
| `POST PhoneExceptions/CreateTraineePhoneRestriction` | `CreateTraineePhoneRestrictionRequest` (`idntTraineeList`, `phoneNumberList`, the dates, conditions, `textRestrictionReason`, `codeRestrictionReason`, approval) | `CreateTraineePhoneRestrictionResponse` (`createdIds` – one record per trainee × number) | Form, create restriction |
| `PUT PhoneExceptions/UpdateTraineePhoneRestriction` | `UpdateTraineePhoneRestrictionRequest` (`idntPrevious` + the restriction fields) | `UpdateTraineePhoneRestrictionResponse` (deactivates the previous version, re-points its permits, returns the new id). 409 when the previous record was replaced or has ended | Form, edit restriction |
| `POST PhoneExceptions/CreateTraineePhonePermit` | `CreateTraineePhonePermitRequest` (`idntTraineeList`, `idntInstitution`, `idntAvivRestrictionNumber`, the dates, conditions, `textPermitReason`, `codePermitReason`, approval) | `CreateTraineePhonePermitResponse`. 409 when the restriction is not active or does not apply; 400 `datePermitStart` when the dates fall outside it; 400 `numbDurationLimit` when the permit's duration is not longer than a duration restriction's | Form, create permit |
| `PUT PhoneExceptions/UpdateTraineePhonePermit` | `UpdateTraineePhonePermitRequest` (`idntPrevious` + the permit fields) | `UpdateTraineePhonePermitResponse` (deactivates the previous permit, returns the new id). 409 when the permit was replaced or has ended, or its restriction has ended; the same two 400s as on create | Form, edit permit |

The actions are those of `PhoneExceptionsController` (`service-layer/`, 2026-11-09); the contract is `phone-exceptions.schema.ts`.

**Service aligned with the client (2026-12-23):** `numbDayOfWeekList` in every conditions object, the restriction's conditions inside `SourceRestrictionSummaryDto` (in the lookup and in the records), and the 400 `numbDurationLimit` for a permit's duration are in the client contract, in the mock, and in the service and the procedures (section W of `service-layer/docs/number-restrictions/decisions.md`). The server side has not been run against a database yet ([pending-decisions](../../pending-decisions.md)).

---

## 8. Prototype demo data (for QA parity)

| Number | Lookup result for the demo trainee (institute "הדר") |
|---|---|
| `0508881122` | 2 results: `"הגבלה ארצית"` and `"הגבלת פנימייה – הדר"` (an "אורות" restriction exists but is excluded). The national one has an existing permit: `"16:00-19:00 · עד 15 דק׳"` |
| `0524443322` | 1 result: `"הגבלת פנימייה – הדר"` – auto-selected |
| `039998877` | 1 result: `"הגבלה ארצית"` – auto-selected, with an existing permit: `"כל היום · טלפון משרד הפנימייה"` |
| `0526667788` | 1 result: `"הגבלה לחניך"` (from a restriction record of this trainee), type `"הגבלה מלאה"` – auto-selected |
| `0537778899` | 1 result: `"הגבלה לחניך"`, type `"הגבלת משך שיחה - עד 10 דק׳"`, with the line `"היתר בתוך ההגבלה: שישי"` – auto-selected. A permit with a duration on it must be longer than 10 minutes (added 2026-12-23, for the duration floor of §2.3) |
| `0523334455` | 1 result: `"הגבלה לחניך"` that starts in the future, type `"הגבלה מלאה"`, with a window of days, hours and two devices |
| `0549990000` | 0 results – its national restriction has ended |

Every general restriction shows the type `"הגבלה מלאה"` and no window line.
