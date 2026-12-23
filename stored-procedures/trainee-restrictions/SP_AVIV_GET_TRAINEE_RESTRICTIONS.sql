USE [ZeroThree03]
GO

SET ANSI_NULLS ON
GO

SET QUOTED_IDENTIFIER ON
GO

-- =============================================
-- Author:        Aviv service
-- Create date:   09-11-26
-- Description:   שליפת ההיסטוריה המלאה של "הגבלות לחניך" של חניכים – כל השורות הפעילות (LOGI_ACTIVE = 1),
--                גם אלה שהסתיימו (B-5). שלוש תוצאות, מורכבות לתשובה אחת בסרביס (T-6, W-8, 02-architecture.md §3):
--                1 ההגבלות (שורת ההגבלה + שורת ההיתר הצמודה + נתיב הקובץ), 2 המכשירים של השורות הצמודות, 3 הימים שלהן.
--                I-19: הדגל IsEnded ומזהה השורה הצמודה (ConditionsRowId) מחושבים כאן, והסרביס מעביר אותם כמו שהם.
--                T-2, W-4: משך השיחה יושב על שורת ההגבלה; חלון ההיתר (ימים, מכשירים, ושעות ברשומות ישנות) על השורה
--                הצמודה, שקיימת רק כשהוגדר בו משהו.
--                I-22: שם הגורם המאשר מצורף מ-ODSINTERNALDATA..A_WORKERS.
-- =============================================
CREATE OR ALTER PROCEDURE [dbo].[SP_AVIV_GET_TRAINEE_RESTRICTIONS]
    @IDNT_TRAINEE_LIST dbo.INT_TABLE READONLY
AS
BEGIN
    SET NOCOUNT ON;

    -- ===========================================
    -- מחיקת טבלאות זמניות
    -- ===========================================
    DROP TABLE IF EXISTS #Restrictions;

    -- ===========================================
    -- משתנים
    -- ===========================================
    DECLARE @RestrictionTypeTrainee INT = 1;                        -- D-10: DECODE AVIV_RESTRICTION_TYPE – הגבלת חניך (AVIV_TRAINEE_RESTRICTION)
    DECLARE @Today DATE                 = CAST(GETDATE() AS DATE);  -- I-19: IsEnded ברמת יום, לפי שעון השרת (Q-3); יום הסיום כלול (A-8)

    -- ===========================================
    -- איסוף מפתחות: ההגבלות של החניכים ושורות התנאים שלהן
    -- ===========================================
    CREATE TABLE #Restrictions (
        TraineeRestrictionId INT PRIMARY KEY,
        InlineConditionsId   INT NULL
    );

    INSERT INTO #Restrictions (TraineeRestrictionId, InlineConditionsId)
    SELECT  RESTRICTION.IDNT_AVIV_TRAINEE_RESTRICTION,
            INLINE_CONDITIONS.IDNT_AVIV_PERMITS_FOR_RESTRICTION
    FROM    dbo.AVIV_TRAINEE_RESTRICTION AS RESTRICTION (NOLOCK)
    JOIN    @IDNT_TRAINEE_LIST AS TRAINEE_LIST
            ON TRAINEE_LIST.IDNT_GENERAL = RESTRICTION.IDNT_TRAINEE
    -- D-2, D-3, W-4: חלון ההיתר יושב בשורת היתר צמודה עם הדגל LOGI_RESTRICTION_INLINE_PERMIT = 1; בלי חלון אין שורה
    LEFT JOIN dbo.AVIV_PERMITS_FOR_RESTRICTION AS INLINE_CONDITIONS (NOLOCK)
            ON  INLINE_CONDITIONS.IDNT_AVIV_RESTRICTION_TABLE = RESTRICTION.IDNT_AVIV_TRAINEE_RESTRICTION
            AND INLINE_CONDITIONS.CODE_RESTRICTION_TYPE = @RestrictionTypeTrainee
            AND INLINE_CONDITIONS.LOGI_RESTRICTION_INLINE_PERMIT = 1
            AND INLINE_CONDITIONS.LOGI_ACTIVE = 1
    WHERE   RESTRICTION.LOGI_ACTIVE = 1;

    -- ===========================================
    -- תוצאה 1: ההגבלות (TraineeRestrictionRow)
    -- ===========================================
    -- ConditionsRowId: שורת ההיתר הצמודה, שאליה שייכים המכשירים של תוצאה 2 והימים של תוצאה 3; NULL כשאין חלון היתר
    SELECT  KEYS.TraineeRestrictionId                       AS Id,
            CAST(CASE WHEN CAST(RESTRICTION.DATE_RESTRICTION_END AS DATE) < @Today THEN 1 ELSE 0 END AS BIT) AS IsEnded,
            KEYS.InlineConditionsId                         AS ConditionsRowId,
            RESTRICTION.IDNT_TRAINEE                        AS TraineeId,
            RESTRICTION.DATE_RESTRICTION_START              AS DateStart,
            RESTRICTION.DATE_RESTRICTION_END                AS DateEnd,
            RESTRICTION.NUMB_DURATION_LIMIT                 AS NumbDurationLimit,      -- T-2: על שורת ההגבלה; NULL = הגבלה מלאה
            INLINE_CONDITIONS.TIME_PERMIT_START             AS TimePermitStart,
            INLINE_CONDITIONS.TIME_PERMIT_END               AS TimePermitEnd,
            RESTRICTION.TEXT_RESTRICTION_REASON             AS TextReason,             -- T-3: הפירוט החופשי
            RESTRICTION.IDNT_USER_APPROVAL                  AS IdntUserApproval,
            ISNULL(APPROVER.TEXT_FIRST_NAME + N' ' + APPROVER.TEXT_LAST_NAME, N'') AS ApproverName,
            RESTRICTION.IDNT_APPROVED_FILE                  AS IdntApprovedFile,
            APPROVED_FILE.TEXT_FILE                         AS TextFile,
            RESTRICTION.DATE_CREATED                        AS DateCreated,
            RESTRICTION.DATE_UPDATED                        AS DateUpdated,
            RESTRICTION.IDNT_USER_UPDATE                    AS IdntUserUpdate
    FROM    #Restrictions AS KEYS
    JOIN    dbo.AVIV_TRAINEE_RESTRICTION AS RESTRICTION (NOLOCK)
            ON RESTRICTION.IDNT_AVIV_TRAINEE_RESTRICTION = KEYS.TraineeRestrictionId
    LEFT JOIN dbo.AVIV_PERMITS_FOR_RESTRICTION AS INLINE_CONDITIONS (NOLOCK)
            ON INLINE_CONDITIONS.IDNT_AVIV_PERMITS_FOR_RESTRICTION = KEYS.InlineConditionsId
    LEFT JOIN dbo.AVIV_FILE AS APPROVED_FILE (NOLOCK)
            ON APPROVED_FILE.IDNT_AVIV_FILE = RESTRICTION.IDNT_APPROVED_FILE
    -- I-22: שם הגורם המאשר מטבלת העובדים; שמות העמודות משוערים ומאומתים ב-SSMS (צ'קליסט §A.7). בלי שורה – שם ריק (C-8)
    LEFT JOIN ODSINTERNALDATA..A_WORKERS AS APPROVER (NOLOCK)
            ON APPROVER.IDNT_WORKER = RESTRICTION.IDNT_USER_APPROVAL;

    -- ===========================================
    -- תוצאה 2: מכשירים של שורות התנאים (DeviceRow)
    -- ===========================================
    -- E-8 (מתקן את I-15): מזהי מכשירים בלבד. שם המכשיר נבנה רק ב-SP_AVIV_GET_DEVICES, והקליינט מאתר אותו ברשימת המכשירים שבידו;
    -- מכשיר שהוסר (LOGI_ACTIVE = 0) אינו ברשימה ומוצג בקליינט בטקסט נפילה.
    SELECT  PERMIT_DEVICE.IDNT_AVIV_PERMITS_FOR_RESTRICTION AS ConditionsRowId,
            PERMIT_DEVICE.IDNT_DEVICE                       AS DeviceId
    FROM    #Restrictions AS KEYS
    JOIN    dbo.AVIV_PERMITS_DEVICE AS PERMIT_DEVICE (NOLOCK)
            ON PERMIT_DEVICE.IDNT_AVIV_PERMITS_FOR_RESTRICTION = KEYS.InlineConditionsId
    WHERE   KEYS.InlineConditionsId IS NOT NULL
      AND   PERMIT_DEVICE.LOGI_ACTIVE = 1;

    -- ===========================================
    -- תוצאה 3: ימים של שורות התנאים (DayRow)
    -- ===========================================
    -- W-2, W-8: ימי השבוע של חלון ההיתר, 1 = ראשון עד 7 = שבת, כמו שהם נשמרו; אותו מפתח כמו המכשירים
    SELECT  PERMIT_DAY.IDNT_AVIV_PERMITS_FOR_RESTRICTION    AS ConditionsRowId,
            PERMIT_DAY.NUMB_DAY_OF_WEEK                     AS NumbDayOfWeek
    FROM    #Restrictions AS KEYS
    JOIN    dbo.AVIV_PERMITS_DAY AS PERMIT_DAY (NOLOCK)
            ON PERMIT_DAY.IDNT_AVIV_PERMITS_FOR_RESTRICTION = KEYS.InlineConditionsId
    WHERE   KEYS.InlineConditionsId IS NOT NULL
      AND   PERMIT_DAY.LOGI_ACTIVE = 1;
END
GO
