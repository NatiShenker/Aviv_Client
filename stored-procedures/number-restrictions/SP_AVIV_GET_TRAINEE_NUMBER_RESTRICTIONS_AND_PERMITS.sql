USE [ZeroThree03]
GO

SET ANSI_NULLS ON
GO

SET QUOTED_IDENTIFIER ON
GO

-- =============================================
-- Author:        Aviv service
-- Create date:   07-11-26
-- Description:   שליפת ההיסטוריה המלאה של "הגבלות והיתרים למספר" של חניכים –
--                כל השורות הפעילות (LOGI_ACTIVE = 1), גם אלה שהסתיימו (B-5).
--                חמש תוצאות, מורכבות לתשובה אחת בסרביס (A-4, W-8, 02-architecture.md §3):
--                1 הגבלות, 2 היתרים (אותן עמודות + תקציר הגבלת המקור), 3 מכשירים, 4 ימים, 5 פנימיות של הגבלות המקור.
--                המכשירים והימים הם של שלושה סוגי שורות: השורה הצמודה של הגבלה, ההיתר עצמו, והשורה הצמודה של הגבלת
--                המקור של היתר (W-9) – כולן באותה טבלה, ולכן מפתח אחד, ConditionsRowId.
--                I-19: הדגלים IsPermit ו-IsEnded מחושבים כאן, והסרביס מעביר אותם כמו שהם.
--                I-22: שם הגורם המאשר מצורף מ-ODSINTERNALDATA..A_WORKERS בשתי תוצאות הרשומות.
-- =============================================
CREATE OR ALTER PROCEDURE [dbo].[SP_AVIV_GET_TRAINEE_NUMBER_RESTRICTIONS_AND_PERMITS]
    @IDNT_TRAINEE_LIST dbo.INT_TABLE READONLY
AS
BEGIN
    SET NOCOUNT ON;

    -- ===========================================
    -- מחיקת טבלאות זמניות
    -- ===========================================
    DROP TABLE IF EXISTS #TraineeRestrictions, #Permits, #ConditionsRows;

    -- ===========================================
    -- משתנים
    -- ===========================================
    DECLARE @RestrictionTypeNumber INT      = 2;                        -- D-10: DECODE AVIV_RESTRICTION_TYPE – הגבלה למספר (AVIV_RESTRICTION_NUMBER)
    DECLARE @CodeSugLocationInstitute INT   = 3330016;                  -- I-15: סוג מיקום "פנימייה" ב-A_LOCATION, כמו ב-SP_AVIV_GET_LOCATIONS
    DECLARE @Today DATE                     = CAST(GETDATE() AS DATE);  -- I-19: IsEnded ברמת יום, לפי שעון השרת (Q-3); יום הסיום כלול (A-8)

    -- ===========================================
    -- איסוף מפתחות: הגבלות המספר של החניכים
    -- ===========================================
    CREATE TABLE #TraineeRestrictions (
        TraineeRestrictionNumberId INT PRIMARY KEY,
        RestrictionNumberId        INT NOT NULL,
        InlinePermitId             INT NULL
    );

    INSERT INTO #TraineeRestrictions (TraineeRestrictionNumberId, RestrictionNumberId, InlinePermitId)
    SELECT  TRAINEE_RESTRICTION.IDNT_AVIV_TRAINEE_RESTRICTION_NUMBER,
            TRAINEE_RESTRICTION.IDNT_AVIV_RESTRICTION_NUMBER,
            INLINE_CONDITIONS.IDNT_AVIV_PERMITS_FOR_RESTRICTION
    FROM    dbo.AVIV_TRAINEE_RESTRICTION_NUMBER AS TRAINEE_RESTRICTION (NOLOCK)
    JOIN    @IDNT_TRAINEE_LIST AS TRAINEE_LIST
            ON TRAINEE_LIST.IDNT_GENERAL = TRAINEE_RESTRICTION.IDNT_TRAINEE
    -- D-2, D-3, W-4: חלון ההיתר של ההגבלה (ימים / שעות / מכשירים) יושב בשורת היתר צמודה עם הדגל LOGI_RESTRICTION_INLINE_PERMIT = 1;
    -- בלי חלון אין שורה
    LEFT JOIN dbo.AVIV_PERMITS_FOR_RESTRICTION AS INLINE_CONDITIONS (NOLOCK)
            ON  INLINE_CONDITIONS.IDNT_AVIV_RESTRICTION_TABLE = TRAINEE_RESTRICTION.IDNT_AVIV_RESTRICTION_NUMBER
            AND INLINE_CONDITIONS.CODE_RESTRICTION_TYPE = @RestrictionTypeNumber
            AND INLINE_CONDITIONS.IDNT_TRAINEE = TRAINEE_RESTRICTION.IDNT_TRAINEE
            AND INLINE_CONDITIONS.LOGI_RESTRICTION_INLINE_PERMIT = 1
            AND INLINE_CONDITIONS.LOGI_ACTIVE = 1
    WHERE   TRAINEE_RESTRICTION.LOGI_ACTIVE = 1;

    -- ===========================================
    -- איסוף מפתחות: היתרי המספר של החניכים
    -- ===========================================
    CREATE TABLE #Permits (
        PermitId                 INT PRIMARY KEY,
        RestrictionNumberId      INT NOT NULL,
        SourceInlineConditionsId INT NULL
    );

    INSERT INTO #Permits (PermitId, RestrictionNumberId, SourceInlineConditionsId)
    SELECT  PERMIT.IDNT_AVIV_PERMITS_FOR_RESTRICTION,
            PERMIT.IDNT_AVIV_RESTRICTION_TABLE,
            SOURCE_INLINE_CONDITIONS.IDNT_AVIV_PERMITS_FOR_RESTRICTION
    FROM    dbo.AVIV_PERMITS_FOR_RESTRICTION AS PERMIT (NOLOCK)
    JOIN    @IDNT_TRAINEE_LIST AS TRAINEE_LIST
            ON TRAINEE_LIST.IDNT_GENERAL = PERMIT.IDNT_TRAINEE
    -- W-9: חלון ההיתר של הגבלת המקור – השורה הצמודה של אותו חניך על אותה הגבלה. קיימת רק להגבלת חניך שהוגדר בה חלון
    LEFT JOIN dbo.AVIV_PERMITS_FOR_RESTRICTION AS SOURCE_INLINE_CONDITIONS (NOLOCK)
            ON  SOURCE_INLINE_CONDITIONS.IDNT_AVIV_RESTRICTION_TABLE = PERMIT.IDNT_AVIV_RESTRICTION_TABLE
            AND SOURCE_INLINE_CONDITIONS.CODE_RESTRICTION_TYPE = @RestrictionTypeNumber
            AND SOURCE_INLINE_CONDITIONS.IDNT_TRAINEE = PERMIT.IDNT_TRAINEE
            AND SOURCE_INLINE_CONDITIONS.LOGI_RESTRICTION_INLINE_PERMIT = 1
            AND SOURCE_INLINE_CONDITIONS.LOGI_ACTIVE = 1
    WHERE   PERMIT.CODE_RESTRICTION_TYPE = @RestrictionTypeNumber
      AND   PERMIT.LOGI_RESTRICTION_INLINE_PERMIT = 0      -- D-3: רק היתרים שמשתמש יצר; השורה הצמודה אינה רשומה בפני עצמה
      AND   PERMIT.LOGI_ACTIVE = 1;

    -- ===========================================
    -- איסוף מפתחות: השורות שהמכשירים והימים תלויים בהן
    -- ===========================================
    -- UNION ולא UNION ALL: אותה שורה צמודה מגיעה גם מההגבלה של החניך וגם מכל היתר שיושב עליה, ושורה כפולה הייתה מכפילה מכשירים וימים
    CREATE TABLE #ConditionsRows (ConditionsRowId INT PRIMARY KEY);

    INSERT INTO #ConditionsRows (ConditionsRowId)
    SELECT  InlinePermitId
    FROM    #TraineeRestrictions
    WHERE   InlinePermitId IS NOT NULL
    UNION
    SELECT  PermitId
    FROM    #Permits
    UNION
    SELECT  SourceInlineConditionsId
    FROM    #Permits
    WHERE   SourceInlineConditionsId IS NOT NULL;

    -- ===========================================
    -- תוצאה 1: הגבלות (PhoneRecordRow, IsPermit = 0)
    -- ===========================================
    -- ConditionsRowId: שורת ההיתר הצמודה, שאליה שייכים המכשירים של תוצאה 3 והימים של תוצאה 4 (D-2); NULL כשאין חלון היתר
    SELECT  KEYS.TraineeRestrictionNumberId                 AS Id,
            CAST(0 AS BIT)                                  AS IsPermit,
            CAST(CASE WHEN CAST(RESTRICTION.DATE_RESTRICTION_END AS DATE) < @Today THEN 1 ELSE 0 END AS BIT) AS IsEnded,
            KEYS.RestrictionNumberId                        AS RestrictionNumberId,
            KEYS.InlinePermitId                             AS ConditionsRowId,
            TRAINEE_RESTRICTION.IDNT_TRAINEE                AS TraineeId,
            PHONE_NUMBER.IDNT_AVIV_LIST_PHONE_NUMBER        AS PhoneNumberId,
            PHONE_NUMBER.TEXT_PHONE_NUMBER                  AS PhoneNumber,
            RESTRICTION.DATE_RESTRICTION_START              AS DateStart,
            RESTRICTION.DATE_RESTRICTION_END                AS DateEnd,
            RESTRICTION.NUMB_DURATION_LIMIT                 AS NumbDurationLimit,      -- W-3: על שורת האב; NULL = הגבלה מלאה
            INLINE_CONDITIONS.TIME_PERMIT_START             AS TimePermitStart,
            INLINE_CONDITIONS.TIME_PERMIT_END               AS TimePermitEnd,
            RESTRICTION.TEXT_RESTRICTION_REASON             AS TextReason,
            RESTRICTION.IDNT_USER_APPROVAL                  AS IdntUserApproval,
            ISNULL(APPROVER.TEXT_FIRST_NAME + N' ' + APPROVER.TEXT_LAST_NAME, N'') AS ApproverName,
            RESTRICTION.IDNT_APPROVED_FILE                  AS IdntApprovedFile,
            APPROVED_FILE.TEXT_FILE                         AS TextFile,
            RESTRICTION.DATE_CREATED                        AS DateCreated,
            RESTRICTION.DATE_UPDATED                        AS DateUpdated,
            RESTRICTION.IDNT_USER_UPDATE                    AS IdntUserUpdate
    FROM    #TraineeRestrictions AS KEYS
    JOIN    dbo.AVIV_TRAINEE_RESTRICTION_NUMBER AS TRAINEE_RESTRICTION (NOLOCK)
            ON TRAINEE_RESTRICTION.IDNT_AVIV_TRAINEE_RESTRICTION_NUMBER = KEYS.TraineeRestrictionNumberId
    JOIN    dbo.AVIV_RESTRICTION_NUMBER AS RESTRICTION (NOLOCK)
            ON RESTRICTION.IDNT_AVIV_RESTRICTION_NUMBER = KEYS.RestrictionNumberId
    JOIN    dbo.AVIV_LIST_PHONE_NUMBER AS PHONE_NUMBER (NOLOCK)
            ON PHONE_NUMBER.IDNT_AVIV_LIST_PHONE_NUMBER = RESTRICTION.IDNT_AVIV_LIST_PHONE_NUMBER
    LEFT JOIN dbo.AVIV_PERMITS_FOR_RESTRICTION AS INLINE_CONDITIONS (NOLOCK)
            ON INLINE_CONDITIONS.IDNT_AVIV_PERMITS_FOR_RESTRICTION = KEYS.InlinePermitId
    LEFT JOIN dbo.AVIV_FILE AS APPROVED_FILE (NOLOCK)
            ON APPROVED_FILE.IDNT_AVIV_FILE = RESTRICTION.IDNT_APPROVED_FILE
    -- I-22: שם הגורם המאשר מטבלת העובדים; שמות העמודות משוערים ומאומתים ב-SSMS (צ'קליסט §A.7). בלי שורה – שם ריק (C-8)
    LEFT JOIN ODSINTERNALDATA..A_WORKERS AS APPROVER (NOLOCK)
            ON APPROVER.IDNT_WORKER = RESTRICTION.IDNT_USER_APPROVAL;

    -- ===========================================
    -- תוצאה 2: היתרים (PhoneRecordRow, IsPermit = 1) כולל תקציר הגבלת המקור
    -- ===========================================
    -- אותן עמודות כמו בתוצאה 1 ואותם כינויים, ולכן בסרביס שתי התוצאות נקראות לאותה רשימה.
    -- ConditionsRowId של היתר הוא ההיתר עצמו: המכשירים והימים שלו בתוצאות 3 ו-4 מפתחים לפיו.
    SELECT  KEYS.PermitId                                   AS Id,
            CAST(1 AS BIT)                                  AS IsPermit,
            CAST(CASE WHEN CAST(PERMIT.DATE_PERMIT_END AS DATE) < @Today THEN 1 ELSE 0 END AS BIT) AS IsEnded,
            RESTRICTION.IDNT_AVIV_RESTRICTION_NUMBER        AS RestrictionNumberId,
            KEYS.PermitId                                   AS ConditionsRowId,
            PERMIT.IDNT_TRAINEE                             AS TraineeId,
            PHONE_NUMBER.IDNT_AVIV_LIST_PHONE_NUMBER        AS PhoneNumberId,
            PHONE_NUMBER.TEXT_PHONE_NUMBER                  AS PhoneNumber,
            PERMIT.DATE_PERMIT_START                        AS DateStart,
            PERMIT.DATE_PERMIT_END                          AS DateEnd,
            PERMIT.NUMB_DURATION_LIMIT                      AS NumbDurationLimit,
            PERMIT.TIME_PERMIT_START                        AS TimePermitStart,
            PERMIT.TIME_PERMIT_END                          AS TimePermitEnd,
            PERMIT.TEXT_PERMIT_REASON                       AS TextReason,
            PERMIT.IDNT_USER_APPROVAL                       AS IdntUserApproval,
            ISNULL(APPROVER.TEXT_FIRST_NAME + N' ' + APPROVER.TEXT_LAST_NAME, N'') AS ApproverName,
            PERMIT.IDNT_APPROVED_FILE                       AS IdntApprovedFile,
            APPROVED_FILE.TEXT_FILE                         AS TextFile,
            PERMIT.DATE_CREATED                             AS DateCreated,
            PERMIT.DATE_UPDATED                             AS DateUpdated,
            PERMIT.IDNT_USER_UPDATE                         AS IdntUserUpdate,
            -- תקציר הגבלת המקור (SourceRestrictionSummaryDto); הקוד עובר כמו שהוא, הקליינט גוזר ארצי/פנימייתי מהפנימיות של תוצאה 5 (A-5, C-9)
            RESTRICTION.CODE_RESTRICTION_SCOPE              AS SourceCodeRestrictionScope,
            RESTRICTION.DATE_RESTRICTION_START              AS SourceDateStart,
            RESTRICTION.DATE_RESTRICTION_END                AS SourceDateEnd,
            RESTRICTION.TEXT_RESTRICTION_REASON             AS SourceTextReason,
            SOURCE_TRAINEE_RESTRICTION.IDNT_AVIV_TRAINEE_RESTRICTION_NUMBER AS SourceTraineeRestrictionNumberId,
            -- W-9: התנאים של הגבלת המקור עצמה – המשך שלה (הרצפה של משך ההיתר, W-10), וחלון ההיתר שבתוכה.
            -- הגבלה כללית של "חוסאם": בלי משך ובלי שורה צמודה, כלומר הגבלה מלאה
            RESTRICTION.NUMB_DURATION_LIMIT                 AS SourceNumbDurationLimit,
            SOURCE_INLINE_CONDITIONS.TIME_PERMIT_START      AS SourceTimePermitStart,
            SOURCE_INLINE_CONDITIONS.TIME_PERMIT_END        AS SourceTimePermitEnd,
            KEYS.SourceInlineConditionsId                   AS SourceConditionsRowId
    FROM    #Permits AS KEYS
    JOIN    dbo.AVIV_PERMITS_FOR_RESTRICTION AS PERMIT (NOLOCK)
            ON PERMIT.IDNT_AVIV_PERMITS_FOR_RESTRICTION = KEYS.PermitId
    JOIN    dbo.AVIV_RESTRICTION_NUMBER AS RESTRICTION (NOLOCK)
            ON RESTRICTION.IDNT_AVIV_RESTRICTION_NUMBER = KEYS.RestrictionNumberId
    JOIN    dbo.AVIV_LIST_PHONE_NUMBER AS PHONE_NUMBER (NOLOCK)
            ON PHONE_NUMBER.IDNT_AVIV_LIST_PHONE_NUMBER = RESTRICTION.IDNT_AVIV_LIST_PHONE_NUMBER
    -- D-11: להגבלת חניך יש שורת חניך פעילה אחת; להגבלה כללית אין שורה כזו
    LEFT JOIN dbo.AVIV_TRAINEE_RESTRICTION_NUMBER AS SOURCE_TRAINEE_RESTRICTION (NOLOCK)
            ON  SOURCE_TRAINEE_RESTRICTION.IDNT_AVIV_RESTRICTION_NUMBER = RESTRICTION.IDNT_AVIV_RESTRICTION_NUMBER
            AND SOURCE_TRAINEE_RESTRICTION.LOGI_ACTIVE = 1
    LEFT JOIN dbo.AVIV_PERMITS_FOR_RESTRICTION AS SOURCE_INLINE_CONDITIONS (NOLOCK)
            ON SOURCE_INLINE_CONDITIONS.IDNT_AVIV_PERMITS_FOR_RESTRICTION = KEYS.SourceInlineConditionsId
    LEFT JOIN dbo.AVIV_FILE AS APPROVED_FILE (NOLOCK)
            ON APPROVED_FILE.IDNT_AVIV_FILE = PERMIT.IDNT_APPROVED_FILE
    -- I-22: שם הגורם המאשר, כמו בתוצאה 1
    LEFT JOIN ODSINTERNALDATA..A_WORKERS AS APPROVER (NOLOCK)
            ON APPROVER.IDNT_WORKER = PERMIT.IDNT_USER_APPROVAL;

    -- ===========================================
    -- תוצאה 3: מכשירים (DeviceRow)
    -- ===========================================
    -- כל שלושת סוגי השורות יושבים באותה טבלה (AVIV_PERMITS_FOR_RESTRICTION), ולכן סט אחד עם המפתח ConditionsRowId מספיק לכולם.
    -- E-8 (מתקן את I-15): מזהי מכשירים בלבד. שם המכשיר נבנה רק ב-SP_AVIV_GET_DEVICES, והקליינט מאתר אותו ברשימת המכשירים שבידו;
    -- מכשיר שהוסר (LOGI_ACTIVE = 0) אינו ברשימה ומוצג בקליינט בטקסט נפילה.
    SELECT  PERMIT_DEVICE.IDNT_AVIV_PERMITS_FOR_RESTRICTION AS ConditionsRowId,
            PERMIT_DEVICE.IDNT_DEVICE                       AS DeviceId
    FROM    #ConditionsRows AS KEYS
    JOIN    dbo.AVIV_PERMITS_DEVICE AS PERMIT_DEVICE (NOLOCK)
            ON PERMIT_DEVICE.IDNT_AVIV_PERMITS_FOR_RESTRICTION = KEYS.ConditionsRowId
    WHERE   PERMIT_DEVICE.LOGI_ACTIVE = 1;

    -- ===========================================
    -- תוצאה 4: ימים (DayRow)
    -- ===========================================
    -- W-2, W-8: ימי השבוע, 1 = ראשון עד 7 = שבת, כמו שהם נשמרו; אותו מפתח כמו המכשירים
    SELECT  PERMIT_DAY.IDNT_AVIV_PERMITS_FOR_RESTRICTION    AS ConditionsRowId,
            PERMIT_DAY.NUMB_DAY_OF_WEEK                     AS NumbDayOfWeek
    FROM    #ConditionsRows AS KEYS
    JOIN    dbo.AVIV_PERMITS_DAY AS PERMIT_DAY (NOLOCK)
            ON PERMIT_DAY.IDNT_AVIV_PERMITS_FOR_RESTRICTION = KEYS.ConditionsRowId
    WHERE   PERMIT_DAY.LOGI_ACTIVE = 1;

    -- ===========================================
    -- תוצאה 5: פנימיות של הגבלות המקור (InstituteRow)
    -- ===========================================
    -- נדרשת רק להיתרים: הקליינט גוזר מהן את תווית ה-scope של הגבלת המקור ("הגבלת פנימייה – {שם}", C-9).
    -- להגבלות של החניך עצמו (תוצאה 1) אין קישורי פנימייה.
    -- I-15: הפנימיות הן שורות A_LOCATION מסוג "פנימייה", כמו ב-SP_AVIV_GET_LOCATIONS; בלי שורה – שם ריק (C-8)
    SELECT  INSTITUTE_LINK.IDNT_AVIV_RESTRICTION_NUMBER     AS RestrictionNumberId,
            INSTITUTE_LINK.IDNT_INSTITUTE                   AS InstituteId,
            ISNULL(INSTITUTE.TEXT_NAME_LOCATION, N'')       AS InstituteName
    FROM    (SELECT DISTINCT RestrictionNumberId FROM #Permits) AS KEYS
    JOIN    dbo.AVIV_INSTITUTES_RESTRICTION_NUMBER AS INSTITUTE_LINK (NOLOCK)
            ON INSTITUTE_LINK.IDNT_AVIV_RESTRICTION_NUMBER = KEYS.RestrictionNumberId
    LEFT JOIN ODSINTERNALDATA..A_LOCATION AS INSTITUTE (NOLOCK)
            ON  INSTITUTE.IDNT_LOCATION_TRAINEE = INSTITUTE_LINK.IDNT_INSTITUTE
            AND INSTITUTE.CODE_SUG_LOCATION = @CodeSugLocationInstitute
    WHERE   INSTITUTE_LINK.LOGI_ACTIVE = 1;
END
GO
