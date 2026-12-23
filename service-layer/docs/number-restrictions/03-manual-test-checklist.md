# Number restrictions and permits – server side, phase 3: manual test checklist

Status: batch 4 of phase 3, written 2026-11-09. Everything in `service-layer/` and `stored-procedures/` is carried by hand to the real .NET 8 service and to SSMS; nothing in this repository runs it. This checklist is the order in which to carry it, what to look at after each step, and which open items the run settles. Decisions referenced here (D-n, A-n, P-n, I-n, Q-n, C-n) are in [decisions.md](decisions.md); the design is in [02-architecture.md](02-architecture.md).

Amended 2026-12-23 for the permit window (decisions.md section W): a third schema script (§B.5–B.9), all six procedures re-created (§C), the test script with five result sets per read, Saves 7–8 and Errors 13–15 (§D), and the smoke tests of §F.4.12. Nothing of this was run here either: the C# was compiled against stand-ins for the external packages, and the SQL waits for this checklist.

How to use: work top to bottom, tick each box, and write what you saw next to any box that did not match. Sections A–E are SSMS only. Section F needs the service solution. Section G needs the client with the C-list applied (section G.1).

---

## A. Environment checks (SSMS, read-only, once)

Run on `ZeroThree03`. Each item names the decision it settles.

- [ ] **A.1 Compatibility level ≥ 130.** `STRING_SPLIT` (A-9) and `DROP TABLE IF EXISTS` need it.

```sql
SELECT name, compatibility_level FROM sys.databases WHERE name = DB_NAME();
```

- [ ] **A.2 Collation of the database vs. tempdb (Q-13).** The two save-side temp tables `#Numbers` are `VARCHAR(15)` without `COLLATE`, so they take tempdb's collation, and the procedures compare them column-to-column with `AVIV_LIST_PHONE_NUMBER.TEXT_PHONE_NUMBER`. Same collation → fine. Different → error 468 ("Cannot resolve the collation conflict") on every create and every lookup, regardless of the data. In that case add `COLLATE DATABASE_DEFAULT` to `PhoneNumber` in `SP_AVIV_CREATE_TRAINEE_RESTRICTION_NUMBER` (line 57) and `SP_AVIV_GET_RESTRICTIONS_FOR_PERMIT` (line 43) before section C.

```sql
SELECT name, collation_name, is_read_committed_snapshot_on
FROM   sys.databases
WHERE  name IN (DB_NAME(), 'tempdb');
```

- [ ] **A.3 Server clock (Q-3).** `IsEnded` in the history and "not ended" in the lookup use `CAST(GETDATE() AS DATE)` (I-19, P-10). The server must be on Israel time, or a record ends a day early or late.

```sql
SELECT GETDATE() AS server_now, SYSDATETIMEOFFSET() AS server_now_with_offset;
```

- [ ] **A.4 Primary keys are IDENTITY (I-11).** The save procedures use `SCOPE_IDENTITY()`, and the test script inserts without keys. Expected: one row per table, seven rows.

```sql
SELECT OBJECT_NAME(object_id) AS table_name, name AS identity_column
FROM   sys.identity_columns
WHERE  object_id IN (OBJECT_ID('dbo.AVIV_LIST_PHONE_NUMBER'), OBJECT_ID('dbo.AVIV_RESTRICTION_NUMBER'),
                     OBJECT_ID('dbo.AVIV_TRAINEE_RESTRICTION_NUMBER'), OBJECT_ID('dbo.AVIV_INSTITUTES_RESTRICTION_NUMBER'),
                     OBJECT_ID('dbo.AVIV_PERMITS_FOR_RESTRICTION'), OBJECT_ID('dbo.AVIV_PERMITS_DEVICE'), OBJECT_ID('dbo.AVIV_FILE'));
```

- [ ] **A.5 Details and phone columns: type, length, collation (I-14, Q-2, P-7).** `TEXT_RESTRICTION_REASON` is assumed to hold 1000 characters. If `max_length` is smaller, change the three places listed in I-14 (`@TEXT_RESTRICTION_REASON` / `@TEXT_PERMIT_REASON` in the four save procedures, `PhoneExceptionsLimits.DetailsMaxLength`). A non-Hebrew collation on a `varchar` column stores Hebrew as `?` (P-9; the owner accepted this). `TEXT_PHONE_NUMBER` is expected `varchar(15)`.

```sql
SELECT OBJECT_NAME(COLUMNS.object_id) AS table_name, COLUMNS.name, TYPES.name AS type_name, COLUMNS.max_length, COLUMNS.collation_name, COLUMNS.is_nullable
FROM   sys.columns AS COLUMNS
JOIN   sys.types   AS TYPES ON TYPES.user_type_id = COLUMNS.user_type_id
WHERE  COLUMNS.object_id IN (OBJECT_ID('dbo.AVIV_RESTRICTION_NUMBER'), OBJECT_ID('dbo.AVIV_PERMITS_FOR_RESTRICTION'), OBJECT_ID('dbo.AVIV_LIST_PHONE_NUMBER'))
  AND  COLUMNS.name IN ('TEXT_RESTRICTION_REASON', 'TEXT_PERMIT_REASON', 'TEXT_PHONE_NUMBER');
```

- [ ] **A.6 Nullability of the audit and approval columns (I-18).** The `Rows` classes declare `DateCreated`, `DateUpdated`, `IdntUserUpdate`, `TextReason`, `IdntUserApproval`, `IdntApprovedFile` as nullable because the real definitions are unknown. If every one of them is `NOT NULL` in all three tables, the properties in `Models/PhoneExceptionsRows.cs` can be tightened; if any is nullable, leave them. Either way the DTOs are unaffected.

```sql
SELECT OBJECT_NAME(object_id) AS table_name, name, is_nullable
FROM   sys.columns
WHERE  object_id IN (OBJECT_ID('dbo.AVIV_RESTRICTION_NUMBER'), OBJECT_ID('dbo.AVIV_TRAINEE_RESTRICTION_NUMBER'), OBJECT_ID('dbo.AVIV_PERMITS_FOR_RESTRICTION'))
  AND  name IN ('DATE_CREATED', 'DATE_UPDATED', 'IDNT_USER_UPDATE', 'TEXT_RESTRICTION_REASON', 'TEXT_PERMIT_REASON', 'IDNT_USER_APPROVAL', 'IDNT_APPROVED_FILE')
ORDER BY table_name, name;
```

- [ ] **A.7 Lookup tables and columns (I-15).** The read procedures join the institute name by these exact columns, the ones `SP_AVIV_GET_LOCATIONS` uses. A wrong name fails at `CREATE PROCEDURE` time, not at run time, so this check is cheap. The query must return a row. *(2026-11-10, E-8: the device name is no longer joined – the device sets return ids only; the devices table is checked in [../devices/03-manual-test-checklist.md §A](../devices/03-manual-test-checklist.md).)*

```sql
SELECT TOP (1) IDNT_LOCATION_TRAINEE, TEXT_NAME_LOCATION, CODE_SUG_LOCATION
FROM   ODSINTERNALDATA..A_LOCATION WHERE CODE_SUG_LOCATION = 3330016;   -- institute type, as in SP_AVIV_GET_LOCATIONS
```

- [ ] **A.7b Approver name columns (I-22, added 2026-11-09).** The history procedures of both features join `ODSINTERNALDATA..A_WORKERS` by `IDNT_WORKER` and build the name from `TEXT_FIRST_NAME + ' ' + TEXT_LAST_NAME`. All three names are assumptions. The query must return a row; if a column differs, change it in the three joins (`SP_AVIV_GET_TRAINEE_NUMBER_RESTRICTIONS_AND_PERMITS` sets 1 and 2, `SP_AVIV_GET_TRAINEE_RESTRICTIONS` set 1) before section C, and record the real names in §H.

```sql
SELECT TOP (1) IDNT_WORKER, TEXT_FIRST_NAME, TEXT_LAST_NAME FROM ODSINTERNALDATA..A_WORKERS;
```

- [ ] **A.8 `dbo.INT_TABLE` has the column `IDNT_GENERAL`** (used by the reference; all six procedures rely on it – since 2026-12-23 also for the days list, `@NUMB_DAY_OF_WEEK_LIST`).
- [ ] **A.9 `DECODE` column names.** Section 1 of the DDL script is commented out until the real column list is known. Write the names down for B.3.

---

## B. Apply the schema changes (`stored-procedures/schema/01-proposed-schema-changes.sql`)

- [ ] **B.1 Run the script** on `ZeroThree03`. It is re-runnable; every step checks before it acts. Expected: no errors, "Commands completed successfully".
- [ ] **B.2 Verify the three columns.** Expected: three rows, `CODE_RESTRICTION_SCOPE int NOT NULL` default 1, `LOGI_RESTRICTION_INLINE_PERMIT bit NOT NULL` default 0, `TEXT_PERMIT_REASON varchar(1000) NULL`.

```sql
SELECT OBJECT_NAME(COLUMNS.object_id) AS table_name, COLUMNS.name, TYPES.name AS type_name, COLUMNS.max_length, COLUMNS.is_nullable
FROM   sys.columns AS COLUMNS
JOIN   sys.types   AS TYPES ON TYPES.user_type_id = COLUMNS.user_type_id
WHERE  COLUMNS.name IN ('CODE_RESTRICTION_SCOPE', 'LOGI_RESTRICTION_INLINE_PERMIT', 'TEXT_PERMIT_REASON');
```

- [ ] **B.3 Insert the two `DECODE` sets** (`AVIV_RESTRICTION_TYPE` 1–2, `AVIV_RESTRICTION_SCOPE` 1–2) with the column names from A.9, then uncomment or adapt section 1 of the script so that it stays the single source (D-10).
- [ ] **B.4 Existing rows.** All pre-existing `AVIV_RESTRICTION_NUMBER` rows now carry `CODE_RESTRICTION_SCOPE = 1` (general) and all pre-existing `AVIV_PERMITS_FOR_RESTRICTION` rows carry the flag 0 (user permit). Confirm with the owner of those rows that this reading is right (Q-11).

### The permit-window script (`stored-procedures/schema/03-proposed-schema-changes-permit-window.sql`, added 2026-12-23)

Run it after the 01 and 02 scripts and before section C: the procedures of both features read and write the new table and the new column.

- [ ] **B.5 Count before the run (W-5).** Run the two commented queries at the head of step 3 of the script: `DurationsToMove` (inline rows of number restrictions that carry a duration) and `InlineRowsWithDurationOnly` (active ones with no hours and no devices, which will be deactivated). Write both numbers down. If the Cellcom job has to see the moved rows again, agree with its owner how they are stamped before the run (Q-6).
- [ ] **B.6 Run the script** on `ZeroThree03`. It is re-runnable; a second run changes nothing. Expected: no errors.
- [ ] **B.7 Verify the table and the column (W-2, W-3).** Expected: the columns of `AVIV_PERMITS_DAY` with `IDNT_AVIV_PERMITS_DAY` as IDENTITY, and one row for `AVIV_RESTRICTION_NUMBER.NUMB_DURATION_LIMIT`, nullable.

```sql
SELECT OBJECT_NAME(object_id) AS table_name, column_id, name, is_nullable, is_identity
FROM   sys.columns
WHERE  object_id = OBJECT_ID('dbo.AVIV_PERMITS_DAY')
   OR  (object_id = OBJECT_ID('dbo.AVIV_RESTRICTION_NUMBER') AND name = 'NUMB_DURATION_LIMIT')
ORDER BY table_name, column_id;
```

- [ ] **B.8 Generic columns of the new table (WQ-4).** Run the first commented query of step 4 of the script and compare `AVIV_PERMITS_DAY` with `AVIV_PERMITS_DEVICE`. If the DBA created the table in another way, the seven columns the procedures use must exist – `IDNT_AVIV_PERMITS_FOR_RESTRICTION`, `NUMB_DAY_OF_WEEK`, `DATE_CREATED`, `DATE_UPDATED`, `LOGI_ACTIVE`, `IDNT_USER_UPDATE`, `LAST_REQUEST_UID` – and any other `NOT NULL` column needs a default.
- [ ] **B.9 Verify the data move (W-5).** Run the second commented query of step 4: expected 0 (no inline row of a number restriction carries a duration). On the first run the query below returns the `DurationsToMove` of B.5 (one inline row per restriction version).

```sql
SELECT COUNT(*) AS ParentsWithDuration FROM dbo.AVIV_RESTRICTION_NUMBER WHERE NUMB_DURATION_LIMIT IS NOT NULL;
```

---

## C. Create the six procedures (`stored-procedures/number-restrictions/`)

Each file starts with `USE [ZeroThree03]` and uses `CREATE OR ALTER`, so the order does not matter and re-running is safe. If A.2 found different collations, apply the `COLLATE DATABASE_DEFAULT` change first. *(2026-12-23)* All six changed for the permit window: re-create every one of them, after §B.5–B.9.

- [ ] **C.1** `SP_AVIV_GET_TRAINEE_NUMBER_RESTRICTIONS_AND_PERMITS.sql`
- [ ] **C.2** `SP_AVIV_GET_RESTRICTIONS_FOR_PERMIT.sql`
- [ ] **C.3** `SP_AVIV_CREATE_TRAINEE_RESTRICTION_NUMBER.sql`
- [ ] **C.4** `SP_AVIV_UPDATE_TRAINEE_RESTRICTION_NUMBER.sql`
- [ ] **C.5** `SP_AVIV_CREATE_TRAINEE_PERMIT_FOR_RESTRICTION_NUMBER.sql`
- [ ] **C.6** `SP_AVIV_UPDATE_TRAINEE_PERMIT_FOR_RESTRICTION_NUMBER.sql`
- [ ] **C.7 Verify.** Expected: six rows.

```sql
SELECT name, modify_date FROM sys.procedures WHERE name LIKE 'SP_AVIV_%RESTRICTION%' OR name LIKE 'SP_AVIV_%PERMIT%' ORDER BY name;
```

A failure at this step is almost always a column name (A.7) or a missing DDL column (B.2) – or, since 2026-12-23, the missing table or column of B.7.

---

## D. Run the test script (`stored-procedures/number-restrictions/00-test-data.sql`)

Run the whole file (F5) and read the grids top to bottom. The script is re-runnable: it removes everything of the test number series `05999900xx` first, including rows that the save examples created. Reference ids (trainee 999001, institute 999001, approver 999001, user 999999, devices 999001 / 999002) exist nowhere else, so `DeviceName` and `InstituteName` come back empty on purpose (I-15, C-8).

Dates are relative to today, so the expectations hold whenever the script runs. *(2026-12-23)* Friday is day 6 (W-2). N3 is now a **duration** restriction of 10 minutes with a permit window: Fridays, 08:00–20:00, from two devices.

### D.1 Scenario ids

- [ ] One grid, 13 rows, every `Id` filled. Keep it open: the ids are used when calling the procedures by hand.

### D.2 Read 1 – history of the trainee (five grids since 2026-12-23)

- [ ] **Set 1 – restrictions:** 2 rows, `IsPermit` 0.
  - N3 (`0599990003`): `IsEnded` 0, `ConditionsRowId` set, `NumbDurationLimit` 10 (read from the parent row, W-3), `TimePermitStart` 08:00, `TimePermitEnd` 20:00, `TextReason` filled, `TextFile` = the test path.
  - N4 (`0599990004`): `IsEnded` 1, `ConditionsRowId` NULL, conditions NULL.
- [ ] **Set 2 – permits:** 3 rows, `IsPermit` 1, `ConditionsRowId` = `Id`.
  - N2 active: `IsEnded` 0, 16:00–19:00, 15 minutes, `SourceCodeRestrictionScope` 1, `SourceTraineeRestrictionNumberId` NULL.
  - N2 ended: `IsEnded` 1, `SourceCodeRestrictionScope` 1.
  - N4 permit: `IsEnded` 0 (it still runs although its restriction ended, P-11), `SourceCodeRestrictionScope` 2, `SourceTraineeRestrictionNumberId` = N4's trainee row.
  - All three (W-9): `SourceNumbDurationLimit` NULL, `SourceTimePermitStart` / `SourceTimePermitEnd` NULL, `SourceConditionsRowId` NULL – N2 is a general restriction and N4 is a full one with no window.
- [ ] **Set 3 – devices:** 3 rows keyed by `ConditionsRowId`: N3's conditions row → 999001 and 999002; the active N2 permit → 999001. Two columns only (`ConditionsRowId`, `DeviceId`; E-8, 2026-11-10).
- [ ] **Set 4 – days (W-8):** 2 rows keyed by `ConditionsRowId`: N3's conditions row → 6; the active N2 permit → 6. Two columns only (`ConditionsRowId`, `NumbDayOfWeek`).
- [ ] **Set 5 – institutes:** 0 rows (N2 is national, N4 is the trainee's own).

### D.3 Read 2 – lookup from the trainee's institute, four numbers (five grids since 2026-12-23)

- [ ] **Set 1 – restrictions:** 3 rows: N1 narrowed to institute 999001 (`CodeRestrictionScope` 1), N2 national (`CodeRestrictionScope` 1), N3 the trainee's own (`CodeRestrictionScope` 2, `TraineeRestrictionNumberId` set). Not returned: N1's other-institute restriction, N4 (ended). `0599990004` has no row.
  - The restriction's own conditions (W-9): N1 and N2 – `NumbDurationLimit` NULL, times NULL, `ConditionsRowId` NULL; N3 – `NumbDurationLimit` 10, 08:00–20:00, `ConditionsRowId` = `InlineConditions (N3)` of D.1.
- [ ] **Set 2 – institutes:** 1 row, N1 → 999001.
- [ ] **Set 3 – existing permits:** 1 row, the active N2 permit (the ended one is excluded).
- [ ] **Set 4 – devices:** 3 rows keyed by `ConditionsRowId`: N3's conditions row → 999001 and 999002; the N2 permit → 999001.
- [ ] **Set 5 – days:** 2 rows: N3's conditions row → 6; the N2 permit → 6.

### D.4 Read 3 – the same lookup from another institute

- [ ] Set 1: N1's **other-institute** restriction, N2, N3. The trainee's own restriction does not depend on the institute.

### D.5 Read 4 – a number without restrictions (`0599990099`)

- [ ] Five empty grids, no error.

### D.6 Saves 1–8 (one grid each; 7 and 8 added 2026-12-23)

- [ ] **Save 1 – create duration restriction on two new numbers:** 2 rows (one trainee row per number), `ParentDuration` 20 (W-3), `InlineDuration` NULL, 10:00–12:00, `DeviceRows` 1 and `DayRows` 1 (the duplicate device and the duplicate day were removed, A-1, W-7). `0599990005` and `0599990006` now exist in `AVIV_LIST_PHONE_NUMBER`.
- [ ] **Save 2 – create a full permit on the trainee's duration restriction (N3):** 1 row, `CreatedId` filled. A permit with no duration is always allowed (W-10).
- [ ] **Save 3 – update restriction, re-pointing:** `Result` OK, `PermitPointsTo` = `NewRestrictionNumberId`, `OldTraineeRowActive` 0, `OldParentActive` 0, `OldInlineActive` 0, `OldInlineActiveDevices` 0, `OldInlineActiveDays` 0, `NewParentDuration` 10, `NewInlineConditionsId` set (the new window has a day, W-4), `NewInlineDays` 1.
- [ ] **Save 4 – create permit on the institute-narrowed restriction:** 1 row. The permit has a duration of 30 minutes; a full restriction sets no floor (W-10).
- [ ] **Save 5 – update permit:** `OldPermitActive` 0, `OldPermitActiveDevices` 0, `OldPermitActiveDays` 0, `Result` OK, `NewPermitActiveDevices` 1.
- [ ] **Save 6 – create permit with `@IDNT_INSTITUTION = NULL`:** 1 row (the check is skipped, C-6; the same call with the trainee's institute is Error 6).
- [ ] **Save 7 – create a duration restriction with no window (`0599990007`):** 1 row, `ParentDuration` 30, `InlineRows` 0 – a duration alone never creates an inline row (W-4).
- [ ] **Save 8 – create a permit longer than that restriction:** `PermitDuration` 45, `DayRows` 1 (Friday was sent twice).

### D.7 Errors 1–15 (one grid each; 13–15 added 2026-12-23)

Every grid must show `ErrorNumber` and `ErrorMessage` equal to its `Expected` column. A grid with `FAIL: no error raised` is a defect.

| # | Call | Expected |
|---|---|---|
| 1 | update restriction – ended (N4) | 50409 `idntPrevious` |
| 2 | update restriction – already replaced (old N3 row) | 50409 `idntPrevious` |
| 3 | update restriction – unknown id | 50409 `idntPrevious` |
| 4 | create restriction – list `' , '` | 50400 `phoneNumberList` |
| 5 | create permit – restriction ended (N4) | 50409 `idntAvivRestrictionNumber` |
| 6 | create permit – another institute's restriction | 50409 `idntAvivRestrictionNumber` |
| 7 | create permit – another trainee on a trainee restriction (I-3) | 50409 `idntAvivRestrictionNumber` |
| 8 | create permit – end date beyond the restriction | 50400 `datePermitStart` |
| 9 | update permit – ended | 50409 `idntPrevious` |
| 10 | update permit – its restriction ended (B-3) | 50409 `idntAvivRestrictionNumber`, and `PermitStillActive` 1 (the claim was rolled back) |
| 11 | update permit – end date beyond the restriction | 50400 `datePermitStart` |
| 12 | update permit – already replaced (old N2 permit) | 50409 `idntPrevious` |
| 13 | create permit of 30 minutes on the 30-minute restriction of Save 7 (W-10) | 50400 `numbDurationLimit` |
| 14 | create permit of 20 minutes on the same restriction | 50400 `numbDurationLimit` |
| 15 | update the Save 8 permit to 30 minutes | 50400 `numbDurationLimit`, and `PermitStillActive` 1 (the claim was rolled back) |

- [ ] All fifteen match.

### D.8 Read 5 – history after the saves (five grids since 2026-12-23)

- [ ] **Set 1:** 5 rows: N3's new version (10 minutes, `ConditionsRowId` = the new inline row, times NULL, `IsEnded` 0), N4 (`IsEnded` 1), `0599990005` and `0599990006` (`ConditionsRowId` set, 20 minutes, 10:00–12:00), `0599990007` (30 minutes, `ConditionsRowId` NULL).
- [ ] **Set 2:** 7 rows: the new N2 permit (Save 5), the ended N2 permit (`IsEnded` 1), the N4 permit, the permit on N3 now pointing to the new parent (`RestrictionNumberId` = `NewRestrictionNumberId` of Save 3), the permit on N1 (Save 4), the permit of Save 6, the permit of Save 8 (45 minutes).
  - The source restriction's own conditions (W-9): the permit on N3 – `SourceNumbDurationLimit` 10 and `SourceConditionsRowId` = N3's new inline row; the Save 8 permit – `SourceNumbDurationLimit` 30 and `SourceConditionsRowId` NULL; every other permit – both NULL.
- [ ] **Set 3 – devices:** 3 rows, all device 999002: one for each of the two Save 1 conditions rows, one for the new N2 permit.
- [ ] **Set 4 – days:** 4 rows, all day 6: one for each of the two Save 1 conditions rows, one for N3's new inline row, one for the Save 8 permit. N3's inline row appears **once**, although it is both N3's window and the source window of the permit on N3. Not returned: the day of the old N2 permit and N3's old day (inactive).
- [ ] **Set 5 – institutes:** 2 rows: N1's restriction → 999001, the other-institute restriction → 999002.

### D.9 After the run

- [ ] **Messages tab:** no red error text outside the fifteen CATCH grids.
- [ ] **Hebrew in `varchar` (Q-2):** open the inserted details. Readable Hebrew means the collation is Hebrew; `????` means it is not (accepted by P-9, but record it).

```sql
SELECT TEXT_RESTRICTION_REASON FROM dbo.AVIV_RESTRICTION_NUMBER AS RESTRICTION
JOIN   dbo.AVIV_LIST_PHONE_NUMBER AS PHONE_NUMBER ON PHONE_NUMBER.IDNT_AVIV_LIST_PHONE_NUMBER = RESTRICTION.IDNT_AVIV_LIST_PHONE_NUMBER
WHERE  PHONE_NUMBER.TEXT_PHONE_NUMBER LIKE '05999900%';
```

- [ ] **Audit stamps (D-14, D-19):** every row written by one save carries the same `LAST_REQUEST_UID`, `IDNT_USER_UPDATE` 999999 and the same `DATE_CREATED`.
- [ ] **Run the script a second time:** same grids, no leftovers from the first run.

---

## E. Concurrency test of the phone-number get-or-create (I-13, two SSMS windows)

The exact statements are at the end of `00-test-data.sql`.

- [ ] **E.1** Window A: `BEGIN TRANSACTION` and create a restriction on `0599990077`; do not commit.
- [ ] **E.2** Window B: the same call. Expected: B **waits** (the application lock `AVIV_LIST_PHONE_NUMBER_GET_OR_CREATE` is held by A).
- [ ] **E.3** Commit A within 5 seconds. Expected: B completes right after A. `SELECT COUNT(*) ... WHERE TEXT_PHONE_NUMBER = '0599990077'` returns 1.
- [ ] **E.4** Repeat, but keep A open longer than 5 seconds. Expected: B fails with error 50500 (the service turns this into 500). After A commits, the count is still 1.
- [ ] **E.5** Clean up by running `00-test-data.sql` again (the number belongs to the test series).

---

## F. Wire the C# into the real service (`service-layer/`)

### F.1 Copy the files into the existing folders

**Superseded on 2026-11-09 by feature 03 (decisions T-12, T-13, T-16 in [../trainee-restrictions/decisions.md](../trainee-restrictions/decisions.md)).** The code that both features share was extracted into feature-neutral files, and the 04 `Models` and `Services` files moved into `PhoneExceptions/` sub-folders. The current copy list of **both** features (37 files) is [../trainee-restrictions/03-manual-test-checklist.md §F.1](../trainee-restrictions/03-manual-test-checklist.md); use it instead of the sixteen-file list that stood here.

`Infrastructure/` is a new folder (namespace `Aviv_Service.Infrastructure`). All files are UTF-8 with BOM; the comments are Hebrew.

### F.2 Adaptation points (the only places that may need a hand edit)

**Superseded on 2026-11-09**: the current table, with the shared files' paths (`Infrastructure/ActingUserId.cs` for the `ICurrentUserService` member, `Infrastructure/ApiActionRunner.cs` for the `SqlClient` namespace, `Repository/ProcedureParameters.cs` for `ToDataTable()`, the DI registrations of both features with their new namespaces), is [../trainee-restrictions/03-manual-test-checklist.md §F.2](../trainee-restrictions/03-manual-test-checklist.md). The table below is the 2026-11-09 morning state, kept for the history of the design; the decision ids still apply.

| # | Where | What to check | Decision |
|---|---|---|---|
| 1 | `Services/PhoneExceptionsOrchestrator.cs`, `GetActingUserId()` | The member of `ICurrentUserService` that holds the user id. The code reads `currentUserService.UserId` as a string and parses it to `int`. Change the member name, or drop the parse if it is already an `int`. | I-7 |
| 2 | `Controllers/PhoneExceptionsController.cs`, `Infrastructure/ApiErrors.cs` | `using Microsoft.Data.SqlClient;` – if the service uses `System.Data.SqlClient`, change the `using` in both files. | I-6 |
| 3 | `Utils/StoredProcedures.PhoneExceptions.cs` | The existing `StoredProcedures` class (the one with `GET_LOCATIONS`) must be `partial`, or copy the six constants into it and delete this file. | A-15 |
| 4 | `Repository/PhoneExceptionsRepository.cs` | `ToDataTable()` on `List<int>` – add the `using` of the namespace where the reference's extension lives. `ConnectionStrings.ZeroThree03` is the same constant `LocationsRepository` uses. | A-16, P-13 |
| 5 | `Repository/PhoneExceptionsRepository.cs` | `IDataAccess.QueryMultiple(parameters, spName, dbName, reader => { ... })` – written against the reference's call shape (an `Action` over Dapper's `GridReader`). If the real signature takes a `Func` or returns a value, adjust the six lambdas; nothing else changes. | A-16 |
| 6 | project file | The code relies on implicit usings (`StatusCodes`, `ILogger<T>`, `IActionResult`, LINQ) and on C# 12 (primary constructors, collection expressions `[]`, `with` on records). The reference already uses primary constructors, so .NET 8 defaults are expected. | I-16 |
| 7 | `Program.cs` (or wherever `ILocationsOrchestrator` is registered) | Add: `builder.Services.AddScoped<IPhoneExceptionsOrchestrator, PhoneExceptionsOrchestrator>();` and `builder.Services.AddScoped<IPhoneExceptionsRepository, PhoneExceptionsRepository>();` | A-11 |

- [ ] **F.3 Build.** Expected: zero errors. Nullable-reference warnings are acceptable. Any error must be one of the seven rows above; anything else is a defect to report back.

### F.4 Smoke tests against the API (Swagger or Postman, with the service's authentication)

Run after section D, so that the test scenario is in the database. Bodies are camelCase JSON; property names match the C# records (`System.Text.Json` default binding).

- [ ] **F.4.1 History.** `POST api/PhoneExceptions/GetTraineePhoneRecords` with `{ "idntTraineeList": [999001] }`. Expected 200 with `records` (count = set 1 + set 2 of D.8 if the saves ran, i.e. 12 since 2026-12-23). Spot-check one restriction and one permit: `isPermit`, `isEnded`, `dateStart` as `yyyy-MM-dd`, `timePermitStart` as `HH:mm`, `devices[]` with `id` / `name` (name empty), `dateCreated` as `yyyy-MM-ddTHH:mm:ss`; on a permit `sourceRestriction.codeRestrictionScope` (1 or 2) and `institutes[]`; on a restriction `sourceRestriction` null. `approver.fullName` is empty for the sentinel approver 999001 and filled for a record saved with a real worker id (I-22; `roleTitle` null).
- [ ] **F.4.2 Empty body.** `POST` with no body. Expected 400 from `[ApiController]` – ASP.NET's `ProblemDetails` body, **not** `ApiErrorDto`. The client treats any 400 without `fieldErrors` as a generic error; note this difference (C-4).
- [ ] **F.4.3 Validator 400.** `{ "idntTraineeList": [] }`. Expected 400 `{ "code": "VALIDATION_ERROR", "message": "idntTraineeList", "fieldErrors": { "idntTraineeList": "" } }`.
- [ ] **F.4.4 Lookup.** `POST LookupPhoneRestrictionsForPermit` with `{ "idntTrainee": 999001, "idntInstitution": 999001, "phoneNumberList": ["059-9990002", "0599990001", "0599990099"] }`. Expected 200, `results` in request order with the **normalized** numbers (`0599990002` first), each with `activeRestrictions` sorted general-national → general-institute → trainee, then by `dateStart`; `0599990099` with an empty list. `existingTraineePermits` filled on N2.
- [ ] **F.4.5 Lookup 400.** `phoneNumberList: ["12345"]` → 400 `phoneNumberList`; `idntInstitution: 0` → 400 `idntInstitution`.
- [ ] **F.4.6 Create restriction 200.** `POST CreateTraineePhoneRestriction` with two numbers, `dateRestrictionStart` today, `dateRestrictionEnd` +30 days, `numbDurationLimit` 20, `timePermitStart` "10:00", `timePermitEnd` "12:00", `idntDeviceList` [999002], `textRestrictionReason` a text, `codeRestrictionReason` 1 (I-23), `idntUserApproval` 999001, `textFile` a path. Expected 200 `{ "createdIds": [a, b] }`; the history then shows both with `isEnded` false; the rows carry `IDNT_USER_UPDATE` = the logged-in user's id (not 999999). No column holds the reason code yet.
- [ ] **F.4.7 Create restriction 400s**, one field at a time; expected `message` = the field: end before start → `dateRestrictionEnd`; `timePermitStart` without `timePermitEnd` → `timePermitEnd`; `numbDurationLimit` 0 or 121 → `numbDurationLimit`; empty `textRestrictionReason` → `textRestrictionReason`; `codeRestrictionReason` 0 or missing → `codeRestrictionReason` (I-23); `idntUserApproval` 0 → `idntUserApproval`; empty `textFile` → `textFile`; `idntDeviceList` [0] → `idntDeviceList`; a number with letters → `phoneNumberList`.
- [ ] **F.4.8 Update restriction 409.** `PUT UpdateTraineePhoneRestriction` with `idntPrevious` of a row the test script already replaced (the old N3 trainee row from D.1). Expected 409 `{ "code": "CONFLICT", "message": "idntPrevious", "fieldErrors": { "idntPrevious": "" } }`.
- [ ] **F.4.9 Create permit 409 / 400 from the procedure.** On N4's parent → 409 `idntAvivRestrictionNumber`; on N2's parent with `datePermitEnd` +100 days → 400 `datePermitStart` (thrown by the procedure, translated by `SqlErrorMapper`).
- [ ] **F.4.10 Create and update permit 200.** Create on N2's parent with `idntInstitution` 999001 and `codePermitReason` 1 → 200 one id; update it with `PUT UpdateTraineePhonePermit` (also with `codePermitReason`) → 200 a new id; the history shows only the new one. `codePermitReason` 0 → 400 `codePermitReason` (I-23).
- [ ] **F.4.11 500 path.** Hold window A of section E open, then `POST CreateTraineePhoneRestriction` on a new number. Expected after 5 seconds: 500 `{ "code": "SERVER_ERROR", "message": "An unexpected error occurred." }` and one log line `Error at CreateTraineePhoneRestriction` with the `SqlException` 50500. Commit A afterwards and clean up (E.5).
- [ ] **F.4.12 Permit window and duration floor (added 2026-12-23, W).** Run after section D.
  - **History.** Every record carries `numbDayOfWeekList` (an array, `[]` when no day was chosen). The permit that sits on N3 has `sourceRestriction.numbDurationLimit` 10 and `sourceRestriction.numbDayOfWeekList` `[6]`; a permit on N1 or N2 has `sourceRestriction.numbDurationLimit` null and empty lists.
  - **Lookup.** `phoneNumberList: ["0599990003", "0599990007"]` with trainee and institute 999001. Expected: N3 with `numbDurationLimit` 10, `numbDayOfWeekList` `[6]`, times null, `idntDeviceList` `[]`, and one existing permit (Save 2: 17:00–19:00, `numbDurationLimit` null, `numbDayOfWeekList` `[]`); `0599990007` with `numbDurationLimit` 30, no window, and one existing permit (Save 8: `numbDurationLimit` 45, `numbDayOfWeekList` `[6]`).
  - **Create restriction with days.** `POST CreateTraineePhoneRestriction` on a new number with `numbDurationLimit` 15, `numbDayOfWeekList` `[7, 6, 6]`, no times, `idntDeviceList` `[]`. Expected 200; the history shows `numbDayOfWeekList` `[6, 7]`; in SSMS the parent row has `NUMB_DURATION_LIMIT` 15, the inline row has `NUMB_DURATION_LIMIT` NULL, and `AVIV_PERMITS_DAY` has two rows for it.
  - **Create restriction with a duration only.** The same call with `numbDayOfWeekList` `[]`. Expected 200; in SSMS there is **no** inline row for it (W-4).
  - **Days 400.** `numbDayOfWeekList` `[0]` or `[8]` → 400 `numbDayOfWeekList` (validator).
  - **Duration floor.** `POST CreateTraineePhonePermit` on the parent of `0599990007` (its id is `idntAvivRestrictionNumber` in the lookup above): `numbDurationLimit` 30 → 400 `numbDurationLimit` (thrown by the procedure, translated by `SqlErrorMapper`); 31 → 200; null → 200.

---

## G. End-to-end with the client

### G.1 Prerequisite: the C-list applied in the client

**Done on 2026-11-09** (client-alignment session): the client follows this list, with I-22 / I-23; what remains for section G is pointing `src/config/serviceEndpoints.ts` at the real service. For the record, the list was: apply the deferred changes (decisions.md section C, architecture §11). File pointers are the places found while writing the server; the client session verifies them.

| ID | Change | Where to start in the client |
|---|---|---|
| C-1 | Save requests send `textFile` (+ `textFileName`); the file-registration step goes away | `src/services/phoneExceptionsService.ts`, `src/services/approvedFilesService.ts`, the approval-file field of the form |
| C-2, C-12 | `reason` / `reasonCode`, `isActive`, `syncStatus`, `requestUid` are not returned; the mutation result holds `createdIds` only. *(2026-11-09, I-23)* The requests carry `codeRestrictionReason` / `codePermitReason`; the card has no reason row | `src/types/phone-exceptions.schema.ts`, `src/types/common.schema.ts`, card and "create similar" logic |
| C-3 | `syncStatus` / `requestUid` comments removed | `src/types/common.schema.ts` |
| C-4 | 400 carries field names only; texts stay in the client | `src/features/number-restrictions/form/numberRecordValidation.ts` (the server-field slot map must use the **server** names: `phoneNumberList`, `idntAvivRestrictionNumber`, `idntTraineeList`, `dateRestrictionStart`…) |
| C-5 | Fix the table-name comment on the permit DTO | `src/types/phone-exceptions.schema.ts` |
| C-6 | `idntInstitution` added to the create-permit request | form save logic, `phoneExceptionsService.ts` |
| C-7 | DB-style field names in requests and responses | `src/types/phone-exceptions.schema.ts`, `phoneExceptionsService.ts`, mock handlers and data |
| C-8 | Empty institute / device names and mocked approver fall back to caches or the id. *(2026-11-09, I-22)* The approver name is joined; "לא צוין" only when it is empty | card and summary components |
| C-9 | `codeRestrictionScope` + `institutes` instead of `scope` | `src/features/number-restrictions/numberRestrictionsLogic.ts` (`buildScopeLabel`), `src/mock-server/data/globalPhoneRestrictionsMockData.ts` |
| C-10 | `isPermit` instead of `type`; `inlinePermitId` gone | record union and type guards in `phone-exceptions.schema.ts` and `numberRestrictionsLogic.ts` |
| C-11 | `isEnded` instead of `temporalStatus`, in the shared `AuditMetadataDto` (histories 03, 04, 05) | `src/types/common.schema.ts`, the shared record-status helper (`isRecordActive = !isEnded`), mocks of the three histories |

Also point `src/config/serviceEndpoints.ts` at the real service; the six paths already match the controller.

### G.2 Flows (mobile in Chrome device mode, and the desktop drawer)

- [ ] **History list** for trainee 999001 (or a real trainee after real saves): restrictions and permits appear; "פעיל" / "הסתיים" from `isEnded`; a permit card shows its source label – "הגבלה ארצית" for N2, "הגבלת פנימייה – …" for N1 (name empty with the sentinel institute), "הגבלה לחניך" for N3 / N4; devices shown on N3 and on the N2 permit; conditions (minutes, hours) shown.
- [ ] **Empty state**: a trainee without records.
- [ ] **Error state**: service stopped → the list shows its error state, not a blank screen.
- [ ] **Create restriction**: one number; several numbers (one record per number appears); with duration, hours and devices; without conditions. Each validator 400 lands on its own field; a 400 for a hidden field (e.g. `idntTraineeList`) shows as a general error.
- [ ] **Create permit**: type a number → lookup → cards sorted national → institute → trainee, each with its existing permits summary → choose → save → the permit appears with the source label. A number without restrictions → the "no restrictions" message. Pick a restriction, end it in SSMS, save → 409 shown as "the restriction is no longer active".
- [ ] **Edit (new version)**: edit a restriction → the history shows the new row only (the old one is `LOGI_ACTIVE` 0 and not returned); a permit that sat on it is still listed and still opens. Edit a permit → same.
- [ ] **Create based on** an ended record: the form opens prefilled, save creates a new record.
- [ ] **Approval file**: `textFile` round-trips; the card shows the file name derived from the path (D-13).
- [ ] **Permit window (added 2026-12-23, W)**: create a full restriction with Friday and one device → its card shows the window as one line ("שישי · " and the device name); create a duration restriction with a window → the same line, and the type label shows the minutes; edit and "create based on" load the days. Create a permit on a duration restriction → the restriction's card in the picker shows its type and window, the duration field shows the hint "ארוך ממשך ההגבלה: X דק׳", and a shorter or equal duration is stopped by the form. The server's own 400 `numbDurationLimit` (F.4.12) lands on the duration field.

---

## H. What the run settles – record the outcome in decisions.md

| Item | Settled by | Record as |
|---|---|---|
| Q-2 Hebrew in `varchar` | A.5, D.9 | collation name and whether Hebrew survives |
| Q-3 server clock | A.3 | Israel time yes / no |
| Q-13 temp-table collation | A.2 | same / different; whether `COLLATE DATABASE_DEFAULT` was added |
| I-11 IDENTITY keys | A.4 | confirmed / which table is not |
| I-14 details length | A.5 | the real `max_length` |
| I-15 lookup column names | A.7, C.7 | confirmed / corrected names |
| I-22 `A_WORKERS` columns (approver name) | A.7b, F.4.1 | confirmed / corrected names; Q-1 closed |
| I-23 reason code accepted, not stored | F.4.6, F.4.7, F.4.10 | 400 on 0; saves succeed; no column written |
| I-18 nullability of audit columns | A.6 | tightened the `Rows` or left nullable |
| I-7 `ICurrentUserService` member | F.2 row 1 | the member name |
| I-6 SqlClient namespace | F.2 row 2 | which one |
| Q-11 writers of general restrictions | B.4 | who writes them; the lock-name convention (I-13) communicated |
| W-2, WQ-4 `AVIV_PERMITS_DAY` | B.7, B.8 | the table's real columns; what differed from the proposal |
| W-5 data move | B.5, B.9 | the two counts before the run; zero inline durations after it |
| W-4 no inline row for a duration alone | D.6 Save 7, F.4.12 | confirmed |
| W-10 duration floor of a permit | D.7 Errors 13–15, F.4.12 | confirmed |
| WQ-1 weekday numbering | the Cellcom job owner | the numbering the job expects |
| WQ-2 unused `NUMB_DURATION_LIMIT` on `AVIV_TRAINEE_RESTRICTION_NUMBER` | the DBA | left empty / dropped |

Anything that did not match an expectation above is a defect in the procedures or the service: report it with the grid or the response body, and the fix lands in a batch 5.
