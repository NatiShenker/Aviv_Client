/* ============================================================================
   Aviv - the permit window inside a restriction (features 03 and 04)
   Schema changes for the DBA - server stage of the "permit inside a restriction"
   model (2026-12-23). Delivered after 01-proposed-schema-changes.sql (feature 04)
   and 02-proposed-schema-changes-trainee-restrictions.sql (feature 03).

   Source of every item: service-layer/docs/number-restrictions/decisions.md,
   section W (IDs W-n, WQ-n).

   WHAT THIS SCRIPT DOES:
     1. Creates dbo.AVIV_PERMITS_DAY - the days of the week of a permit row -
        when it does not exist (W-2).
     2. Adds NUMB_DURATION_LIMIT to dbo.AVIV_RESTRICTION_NUMBER when it does not
        exist (W-3).
     3. Moves the duration of the existing trainee number restrictions from
        their inline permit row to the parent row, and deactivates inline rows
        that are left with nothing in them (W-5).
   The script is re-runnable: every step checks before it acts, and step 3
   changes nothing on a second run.

   RUN ORDER: this script first, then the nine procedures of
   stored-procedures/trainee-restrictions and stored-procedures/number-restrictions.
   The procedures read and write the new table and the new column, so they
   cannot be created (or run) before it.

   NOT APPLIED, by decision:
     - No DECODE rows for the weekdays: a closed, fixed set, kept as constants
       in the client with a range check in the service (W-2).
     - No helper column for the restriction type: the type keeps being derived
       from NUMB_DURATION_LIMIT (W-3).
     - NUMB_DURATION_LIMIT on AVIV_TRAINEE_RESTRICTION_NUMBER is left as it is,
       empty and unused (WQ-2).
     - No CHECK constraints (the 1-7 range is enforced by the service validator)
       and no indexes besides the primary key (D-18, A-1).
     - The hours of existing trainee restrictions (feature 03) are not touched (WQ-3).
   ============================================================================ */

SET NOCOUNT ON;
GO

/* ----------------------------------------------------------------------------
   1. AVIV_PERMITS_DAY - the days of the week of a permit row            (W-2)
   One row per day, hanging on a row of AVIV_PERMITS_FOR_RESTRICTION exactly as
   AVIV_PERMITS_DEVICE rows do: on the inline permit row of a restriction
   (flag 1) or on a permit the user created (flag 0). Written, read and
   deactivated together with that row (P-4).

   NUMB_DAY_OF_WEEK: 1 = Sunday ... 7 = Saturday. The procedures store the number
   as it arrives and never derive it from a date, so SET DATEFIRST does not
   matter. The numbering must be the same in the client, here and in the Cellcom
   job (WQ-1).

   TO CONFIRM WITH THE DBA (WQ-4): the generic columns below follow the list
   documented for every AVIV table (01-business-analysis.md section 2); their
   exact types, nullability and defaults are not in the repository. If the table
   already exists, this block is skipped and nothing is changed.
   ---------------------------------------------------------------------------- */
IF OBJECT_ID('dbo.AVIV_PERMITS_DAY', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.AVIV_PERMITS_DAY (
        IDNT_AVIV_PERMITS_DAY               int IDENTITY(1, 1) NOT NULL
            CONSTRAINT PK_AVIV_PERMITS_DAY PRIMARY KEY,
        IDNT_AVIV_PERMITS_FOR_RESTRICTION   int NOT NULL,
        NUMB_DAY_OF_WEEK                    int NOT NULL,
        -- the generic columns of every AVIV table
        DATE_CREATED                        datetime NULL,
        DATE_UPDATED                        datetime NULL,
        LOGI_ACTIVE                         bit NOT NULL
            CONSTRAINT DF_AVIV_PERMITS_DAY_ACTIVE DEFAULT (1),
        IDNT_USER_UPDATE                    int NULL,
        LAST_REQUEST_UID                    uniqueidentifier NULL,
        LAST_SUCCESS_REQUEST_UID            uniqueidentifier NULL,
        IDNT_CANCELLED_FILE                 int NULL
    );
END;
GO

/* ----------------------------------------------------------------------------
   2. AVIV_RESTRICTION_NUMBER - the duration of a number restriction     (W-3)
   NULL = a full restriction; 1-120 = a duration restriction. The value sits
   next to the dates and the details, as on AVIV_TRAINEE_RESTRICTION (T-2).
   General restrictions written by "hosam" leave it NULL: they are always full.
   ---------------------------------------------------------------------------- */
IF COL_LENGTH('dbo.AVIV_RESTRICTION_NUMBER', 'NUMB_DURATION_LIMIT') IS NULL
BEGIN
    ALTER TABLE dbo.AVIV_RESTRICTION_NUMBER
        ADD NUMB_DURATION_LIMIT int NULL;
END;
GO

/* ----------------------------------------------------------------------------
   3. One-time data move                                                 (W-5)
   Until now the duration of a trainee's number restriction was stored on its
   inline permit row (D-2), and that row was created even when the restriction
   had a duration and nothing else. Under the new reading an inline row IS the
   permit window, so:
     3.1 the duration is copied to the parent row;
     3.2 it is cleared on the inline row, which keeps only the window;
     3.3 an inline row left with no hours, no devices and no days is
         deactivated - an empty window would read as "the restriction never
         applies".
   Replaced versions (LOGI_ACTIVE = 0) are moved too, so the history stays
   consistent. Only DATE_UPDATED is stamped: the move changes where the value is
   stored, not what the restriction means, so IDNT_USER_UPDATE and
   LAST_REQUEST_UID are left alone. If the Cellcom job has to see these rows
   again, the DBA stamps them as agreed with the job's owner (Q-6).

   Read-only check before the run - the rows that will move, and the inline rows
   that will be deactivated:
   -- SELECT COUNT(*) AS DurationsToMove
   -- FROM   dbo.AVIV_PERMITS_FOR_RESTRICTION
   -- WHERE  CODE_RESTRICTION_TYPE = 2 AND LOGI_RESTRICTION_INLINE_PERMIT = 1 AND NUMB_DURATION_LIMIT IS NOT NULL;
   -- SELECT COUNT(*) AS InlineRowsWithDurationOnly
   -- FROM   dbo.AVIV_PERMITS_FOR_RESTRICTION AS INLINE_CONDITIONS
   -- WHERE  INLINE_CONDITIONS.CODE_RESTRICTION_TYPE = 2 AND INLINE_CONDITIONS.LOGI_RESTRICTION_INLINE_PERMIT = 1
   --   AND  INLINE_CONDITIONS.LOGI_ACTIVE = 1 AND INLINE_CONDITIONS.TIME_PERMIT_START IS NULL
   --   AND  NOT EXISTS (SELECT 1 FROM dbo.AVIV_PERMITS_DEVICE AS PERMIT_DEVICE
   --                    WHERE PERMIT_DEVICE.IDNT_AVIV_PERMITS_FOR_RESTRICTION = INLINE_CONDITIONS.IDNT_AVIV_PERMITS_FOR_RESTRICTION
   --                      AND PERMIT_DEVICE.LOGI_ACTIVE = 1);
   ---------------------------------------------------------------------------- */
SET XACT_ABORT ON;

DECLARE @RestrictionTypeNumber INT = 2;             -- D-10: DECODE AVIV_RESTRICTION_TYPE - number restriction
DECLARE @Now DATETIME              = GETDATE();

BEGIN TRANSACTION;

-- 3.1 The duration moves to the parent row. A parent that already has a value was written by the new procedures.
UPDATE  RESTRICTION
SET     NUMB_DURATION_LIMIT = INLINE_CONDITIONS.NUMB_DURATION_LIMIT,
        DATE_UPDATED        = @Now
FROM    dbo.AVIV_RESTRICTION_NUMBER AS RESTRICTION
JOIN    dbo.AVIV_PERMITS_FOR_RESTRICTION AS INLINE_CONDITIONS
        ON  INLINE_CONDITIONS.IDNT_AVIV_RESTRICTION_TABLE = RESTRICTION.IDNT_AVIV_RESTRICTION_NUMBER
        AND INLINE_CONDITIONS.CODE_RESTRICTION_TYPE = @RestrictionTypeNumber
        AND INLINE_CONDITIONS.LOGI_RESTRICTION_INLINE_PERMIT = 1
WHERE   INLINE_CONDITIONS.NUMB_DURATION_LIMIT IS NOT NULL
  AND   RESTRICTION.NUMB_DURATION_LIMIT IS NULL;

-- 3.2 The inline row keeps only the window. Cleared only where the parent now holds the same value.
UPDATE  INLINE_CONDITIONS
SET     NUMB_DURATION_LIMIT = NULL,
        DATE_UPDATED        = @Now
FROM    dbo.AVIV_PERMITS_FOR_RESTRICTION AS INLINE_CONDITIONS
JOIN    dbo.AVIV_RESTRICTION_NUMBER AS RESTRICTION
        ON RESTRICTION.IDNT_AVIV_RESTRICTION_NUMBER = INLINE_CONDITIONS.IDNT_AVIV_RESTRICTION_TABLE
WHERE   INLINE_CONDITIONS.CODE_RESTRICTION_TYPE = @RestrictionTypeNumber
  AND   INLINE_CONDITIONS.LOGI_RESTRICTION_INLINE_PERMIT = 1
  AND   INLINE_CONDITIONS.NUMB_DURATION_LIMIT IS NOT NULL
  AND   RESTRICTION.NUMB_DURATION_LIMIT = INLINE_CONDITIONS.NUMB_DURATION_LIMIT;

-- 3.3 An inline row with nothing in it is not a window: deactivate it.
UPDATE  INLINE_CONDITIONS
SET     LOGI_ACTIVE  = 0,
        DATE_UPDATED = @Now
FROM    dbo.AVIV_PERMITS_FOR_RESTRICTION AS INLINE_CONDITIONS
WHERE   INLINE_CONDITIONS.CODE_RESTRICTION_TYPE = @RestrictionTypeNumber
  AND   INLINE_CONDITIONS.LOGI_RESTRICTION_INLINE_PERMIT = 1
  AND   INLINE_CONDITIONS.LOGI_ACTIVE = 1
  AND   INLINE_CONDITIONS.NUMB_DURATION_LIMIT IS NULL
  AND   INLINE_CONDITIONS.TIME_PERMIT_START IS NULL
  AND   INLINE_CONDITIONS.TIME_PERMIT_END IS NULL
  AND   NOT EXISTS (
            SELECT 1
            FROM   dbo.AVIV_PERMITS_DEVICE AS PERMIT_DEVICE
            WHERE  PERMIT_DEVICE.IDNT_AVIV_PERMITS_FOR_RESTRICTION = INLINE_CONDITIONS.IDNT_AVIV_PERMITS_FOR_RESTRICTION
              AND  PERMIT_DEVICE.LOGI_ACTIVE = 1
        )
  AND   NOT EXISTS (
            SELECT 1
            FROM   dbo.AVIV_PERMITS_DAY AS PERMIT_DAY
            WHERE  PERMIT_DAY.IDNT_AVIV_PERMITS_FOR_RESTRICTION = INLINE_CONDITIONS.IDNT_AVIV_PERMITS_FOR_RESTRICTION
              AND  PERMIT_DAY.LOGI_ACTIVE = 1
        );

COMMIT TRANSACTION;
GO

/* ----------------------------------------------------------------------------
   4. Environment checks (read-only, run once after the script)
   ---------------------------------------------------------------------------- */
-- WQ-4: the columns of the new table, to compare with AVIV_PERMITS_DEVICE.
-- SELECT OBJECT_NAME(COLUMNS.object_id) AS table_name, COLUMNS.column_id, COLUMNS.name, TYPES.name AS type_name,
--        COLUMNS.is_nullable, COLUMNS.is_identity
-- FROM   sys.columns AS COLUMNS
-- JOIN   sys.types   AS TYPES ON TYPES.user_type_id = COLUMNS.user_type_id
-- WHERE  COLUMNS.object_id IN (OBJECT_ID('dbo.AVIV_PERMITS_DAY'), OBJECT_ID('dbo.AVIV_PERMITS_DEVICE'))
-- ORDER BY table_name, COLUMNS.column_id;

-- W-5: after the move no inline row of a number restriction carries a duration, and no active one is empty.
-- SELECT COUNT(*) AS InlineRowsStillWithDuration
-- FROM   dbo.AVIV_PERMITS_FOR_RESTRICTION
-- WHERE  CODE_RESTRICTION_TYPE = 2 AND LOGI_RESTRICTION_INLINE_PERMIT = 1 AND NUMB_DURATION_LIMIT IS NOT NULL;
