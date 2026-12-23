USE [ZeroThree03]
GO

SET ANSI_NULLS ON
GO

SET QUOTED_IDENTIFIER ON
GO

-- =============================================
-- Author:        Aviv service
-- Create date:   07-11-26
-- Description:   יצירת "הגבלה למספר" לחניכים: רשומה לכל זוג חניך × מספר (P-12), בטרנזקציה אחת – הכול או כלום.
--                לכל זוג: שורת אב ב-AVIV_RESTRICTION_NUMBER (scope חניך) עם משך ההגבלה (W-3), שורת חניך
--                ב-AVIV_TRAINEE_RESTRICTION_NUMBER, וכשהוגדר חלון היתר בתוך ההגבלה (W-1: ימים / שעות / מכשירים) שורת
--                היתר צמודה ב-AVIV_PERMITS_FOR_RESTRICTION עם מכשיריה וימיה (D-2, W-4).
--                התוצאה: המזהים שנוצרו בשורת החניך (A-14). 02-architecture.md §10.
-- =============================================
CREATE OR ALTER PROCEDURE [dbo].[SP_AVIV_CREATE_TRAINEE_RESTRICTION_NUMBER]
    @IDNT_TRAINEE_LIST          dbo.INT_TABLE READONLY,
    @PHONE_NUMBER_LIST          VARCHAR(500),             -- A-9: מספרים מנורמלים מופרדים בפסיק
    @DATE_RESTRICTION_START     DATETIME,
    @DATE_RESTRICTION_END       DATETIME,
    @NUMB_DURATION_LIMIT        INT = NULL,               -- NULL = הגבלה מלאה; W-3: נשמר על שורת האב
    @TIME_PERMIT_START          DATETIME = NULL,          -- A-8: שעה על תאריך הבסיס 1900-01-01
    @TIME_PERMIT_END            DATETIME = NULL,
    @IDNT_DEVICE_LIST           dbo.INT_TABLE READONLY,
    @NUMB_DAY_OF_WEEK_LIST      dbo.INT_TABLE READONLY,   -- W-2: ימי השבוע של החלון, 1 = ראשון עד 7 = שבת; ריק = כל הימים
    @TEXT_RESTRICTION_REASON    VARCHAR(1000),            -- D-6: הפירוט החופשי; varchar כמו העמודה (P-9), אורך לפי I-14
    @CODE_RESTRICTION_REASON    INT = NULL,               -- I-23, Q-12: קוד הסיבה מהרשימה – מתקבל ולא נכתב עד שה-DBA יוסיף את העמודה CODE_RESTRICTION_REASON
    @IDNT_USER_APPROVAL         INT,
    @TEXT_FILE                  NVARCHAR(500),            -- D-13: נתיב הקובץ ב-SharePoint
    @IDNT_USER                  INT,                      -- D-14: המשתמש הפועל
    @REQUEST_UID                UNIQUEIDENTIFIER          -- D-19: מזהה הבקשה, נחתם על כל שורה
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    -- ===========================================
    -- מחיקת טבלאות זמניות
    -- ===========================================
    DROP TABLE IF EXISTS #Numbers, #Devices, #Days, #Pairs;

    -- ===========================================
    -- משתנים
    -- ===========================================
    DECLARE @Now DATETIME               = GETDATE();
    DECLARE @RestrictionTypeNumber INT  = 2;              -- D-10: DECODE AVIV_RESTRICTION_TYPE – הגבלה למספר
    DECLARE @ScopeTrainee INT           = 2;              -- D-5: DECODE AVIV_RESTRICTION_SCOPE – חניך
    DECLARE @HasConditions BIT;
    DECLARE @FileId INT;
    DECLARE @LockTimeoutMilliseconds INT = 5000;          -- I-13: המתנה לנעילת ה-get-or-create
    DECLARE @LockResult INT;

    -- ===========================================
    -- רשימות הבקשה
    -- ===========================================
    CREATE TABLE #Numbers (
        PhoneNumber   VARCHAR(15) PRIMARY KEY,
        PhoneNumberId INT NULL
    );

    INSERT INTO #Numbers (PhoneNumber)
    SELECT  DISTINCT LTRIM(RTRIM(SPLIT.value))
    FROM    STRING_SPLIT(@PHONE_NUMBER_LIST, ',') AS SPLIT
    WHERE   LTRIM(RTRIM(SPLIT.value)) <> '';

    CREATE TABLE #Devices (DeviceId INT PRIMARY KEY);     -- A-1: כפילויות מכשירים נמנעות כאן

    INSERT INTO #Devices (DeviceId)
    SELECT  DISTINCT DEVICE_LIST.IDNT_GENERAL
    FROM    @IDNT_DEVICE_LIST AS DEVICE_LIST;

    CREATE TABLE #Days (NumbDayOfWeek INT PRIMARY KEY);   -- W-7: כפילויות ימים נמנעות כאן; הטווח 1–7 נבדק בסרביס (D-18)

    INSERT INTO #Days (NumbDayOfWeek)
    SELECT  DISTINCT DAY_LIST.IDNT_GENERAL
    FROM    @NUMB_DAY_OF_WEEK_LIST AS DAY_LIST;

    -- D-18: שדות חובה
    IF NOT EXISTS (SELECT 1 FROM @IDNT_TRAINEE_LIST) THROW 50400, 'idntTraineeList', 1;
    IF NOT EXISTS (SELECT 1 FROM #Numbers)           THROW 50400, 'phoneNumberList', 1;

    -- W-4: השורה הצמודה היא חלון ההיתר, ולכן היא נוצרת רק כשהוגדר בו משהו – שעות, מכשירים או ימים.
    -- המשך לבדו יושב על שורת האב (W-3) ואינו יוצר אותה: שורה ריקה הייתה נקראת "חלון בלי תנאים"
    SET @HasConditions = CASE
                             WHEN @TIME_PERMIT_START IS NOT NULL
                               OR EXISTS (SELECT 1 FROM #Devices)
                               OR EXISTS (SELECT 1 FROM #Days) THEN 1
                             ELSE 0
                         END;

    BEGIN TRANSACTION;

    -- ===========================================
    -- נעילת ה-get-or-create של המספרים
    -- ===========================================
    -- I-13: אין אינדקס ייחודי על TEXT_PHONE_NUMBER, ולכן שתי שמירות מקבילות של אותו מספר חדש היו יוצרות שתי שורות מילון.
    --       נעילת אפליקציה אחת מסדרת לתור את יצירת המספרים עד סוף הטרנזקציה (משוחררת ב-COMMIT או ב-ROLLBACK).
    --       אי-קבלת הנעילה היא שגיאת שרת (500, "נסה שוב"), לא שגיאת קלט.
    EXEC @LockResult = sp_getapplock
         @Resource    = 'AVIV_LIST_PHONE_NUMBER_GET_OR_CREATE',
         @LockMode    = 'Exclusive',
         @LockOwner   = 'Transaction',
         @LockTimeout = @LockTimeoutMilliseconds;

    IF @LockResult < 0 THROW 50500, 'AVIV_LIST_PHONE_NUMBER_GET_OR_CREATE lock was not acquired', 1;

    -- ===========================================
    -- מספרי הטלפון: יצירת החסרים ושליפת המזהים
    -- ===========================================
    -- הנעילה שלמעלה מבטיחה שרק שמירה אחת בכל רגע מגיעה לכאן, ולכן NOT EXISTS מספיק
    INSERT INTO dbo.AVIV_LIST_PHONE_NUMBER
            (TEXT_PHONE_NUMBER, DATE_CREATED, DATE_UPDATED, LOGI_ACTIVE, IDNT_USER_UPDATE, LAST_REQUEST_UID)
    SELECT  NUMBERS.PhoneNumber, @Now, @Now, 1, @IDNT_USER, @REQUEST_UID
    FROM    #Numbers AS NUMBERS
    WHERE   NOT EXISTS (
                SELECT 1
                FROM   dbo.AVIV_LIST_PHONE_NUMBER AS EXISTING_NUMBER
                WHERE  EXISTING_NUMBER.TEXT_PHONE_NUMBER = NUMBERS.PhoneNumber
            );

    UPDATE  NUMBERS
    SET     PhoneNumberId = PHONE_NUMBER.IDNT_AVIV_LIST_PHONE_NUMBER
    FROM    #Numbers AS NUMBERS
    JOIN    dbo.AVIV_LIST_PHONE_NUMBER AS PHONE_NUMBER
            ON PHONE_NUMBER.TEXT_PHONE_NUMBER = NUMBERS.PhoneNumber;

    -- ===========================================
    -- קובץ האישור
    -- ===========================================
    -- D-13: שורת קובץ אחת לכל שמירה, באותה טרנזקציה
    INSERT INTO dbo.AVIV_FILE
            (TEXT_FILE, DATE_CREATED, DATE_UPDATED, LOGI_ACTIVE, IDNT_USER_UPDATE, LAST_REQUEST_UID)
    VALUES  (@TEXT_FILE, @Now, @Now, 1, @IDNT_USER, @REQUEST_UID);

    SET @FileId = SCOPE_IDENTITY();

    -- ===========================================
    -- הרשומות: זוג חניך × מספר בכל סיבוב
    -- ===========================================
    -- I-1: לולאה פשוטה במקום INSERT מבוסס-סט, כי כל שורת אב צריכה את שורת החניך שלה והכמויות זעירות
    CREATE TABLE #Pairs (
        Seq                        INT IDENTITY(1, 1) PRIMARY KEY,
        TraineeId                  INT NOT NULL,
        PhoneNumberId              INT NOT NULL,
        TraineeRestrictionNumberId INT NULL                -- מתמלא בסיבוב
    );

    INSERT INTO #Pairs (TraineeId, PhoneNumberId)
    SELECT  DISTINCT TRAINEE_LIST.IDNT_GENERAL, NUMBERS.PhoneNumberId
    FROM    @IDNT_TRAINEE_LIST AS TRAINEE_LIST
    CROSS JOIN #Numbers AS NUMBERS;

    DECLARE @Seq INT = 1;
    DECLARE @LastSeq INT = (SELECT MAX(Seq) FROM #Pairs);
    DECLARE @TraineeId INT, @PhoneNumberId INT;
    DECLARE @RestrictionNumberId INT, @TraineeRestrictionNumberId INT, @InlineConditionsId INT;

    WHILE @Seq <= @LastSeq
    BEGIN
        SELECT  @TraineeId = TraineeId, @PhoneNumberId = PhoneNumberId
        FROM    #Pairs
        WHERE   Seq = @Seq;

        -- שורת האב: המספר, התאריכים, המשך (W-3), הפירוט והאישור
        INSERT INTO dbo.AVIV_RESTRICTION_NUMBER
                (IDNT_AVIV_LIST_PHONE_NUMBER, CODE_RESTRICTION_SCOPE, DATE_RESTRICTION_START, DATE_RESTRICTION_END,
                 NUMB_DURATION_LIMIT, TEXT_RESTRICTION_REASON, IDNT_APPROVED_FILE, IDNT_USER_APPROVAL,
                 DATE_CREATED, DATE_UPDATED, LOGI_ACTIVE, IDNT_USER_UPDATE, LAST_REQUEST_UID)
        VALUES  (@PhoneNumberId, @ScopeTrainee, @DATE_RESTRICTION_START, @DATE_RESTRICTION_END,
                 @NUMB_DURATION_LIMIT, @TEXT_RESTRICTION_REASON, @FileId, @IDNT_USER_APPROVAL,
                 @Now, @Now, 1, @IDNT_USER, @REQUEST_UID);

        SET @RestrictionNumberId = SCOPE_IDENTITY();

        -- שורת החניך (D-11: אחת לאב; המזהה שלה הוא ה-id של הרשומה בקליינט)
        INSERT INTO dbo.AVIV_TRAINEE_RESTRICTION_NUMBER
                (IDNT_AVIV_RESTRICTION_NUMBER, IDNT_TRAINEE,
                 DATE_CREATED, DATE_UPDATED, LOGI_ACTIVE, IDNT_USER_UPDATE, LAST_REQUEST_UID)
        VALUES  (@RestrictionNumberId, @TraineeId,
                 @Now, @Now, 1, @IDNT_USER, @REQUEST_UID);

        SET @TraineeRestrictionNumberId = SCOPE_IDENTITY();

        -- חלון ההיתר: שורת היתר צמודה, מכשיריה וימיה (D-2, D-3; I-2: תאריכי ההגבלה מועתקים אליה; P-3: בלי פירוט ואישור).
        -- W-3: בלי NUMB_DURATION_LIMIT – המשך על שורת האב, והשורה הצמודה מחזיקה רק את החלון
        IF @HasConditions = 1
        BEGIN
            INSERT INTO dbo.AVIV_PERMITS_FOR_RESTRICTION
                    (IDNT_AVIV_RESTRICTION_TABLE, CODE_RESTRICTION_TYPE, IDNT_TRAINEE, LOGI_RESTRICTION_INLINE_PERMIT,
                     DATE_PERMIT_START, DATE_PERMIT_END, TIME_PERMIT_START, TIME_PERMIT_END,
                     DATE_CREATED, DATE_UPDATED, LOGI_ACTIVE, IDNT_USER_UPDATE, LAST_REQUEST_UID)
            VALUES  (@RestrictionNumberId, @RestrictionTypeNumber, @TraineeId, 1,
                     @DATE_RESTRICTION_START, @DATE_RESTRICTION_END, @TIME_PERMIT_START, @TIME_PERMIT_END,
                     @Now, @Now, 1, @IDNT_USER, @REQUEST_UID);

            SET @InlineConditionsId = SCOPE_IDENTITY();

            INSERT INTO dbo.AVIV_PERMITS_DEVICE
                    (IDNT_AVIV_PERMITS_FOR_RESTRICTION, IDNT_DEVICE,
                     DATE_CREATED, DATE_UPDATED, LOGI_ACTIVE, IDNT_USER_UPDATE, LAST_REQUEST_UID)
            SELECT  @InlineConditionsId, DEVICES.DeviceId,
                    @Now, @Now, 1, @IDNT_USER, @REQUEST_UID
            FROM    #Devices AS DEVICES;

            -- W-2: הימים נכתבים כמו המכשירים – שורה לכל יום, תלויה בשורת ההיתר הצמודה
            INSERT INTO dbo.AVIV_PERMITS_DAY
                    (IDNT_AVIV_PERMITS_FOR_RESTRICTION, NUMB_DAY_OF_WEEK,
                     DATE_CREATED, DATE_UPDATED, LOGI_ACTIVE, IDNT_USER_UPDATE, LAST_REQUEST_UID)
            SELECT  @InlineConditionsId, DAYS.NumbDayOfWeek,
                    @Now, @Now, 1, @IDNT_USER, @REQUEST_UID
            FROM    #Days AS DAYS;
        END

        UPDATE  #Pairs
        SET     TraineeRestrictionNumberId = @TraineeRestrictionNumberId
        WHERE   Seq = @Seq;

        SET @Seq += 1;
    END

    COMMIT TRANSACTION;

    -- ===========================================
    -- המזהים שנוצרו (CreatedIdRow)
    -- ===========================================
    SELECT  TraineeRestrictionNumberId AS CreatedId
    FROM    #Pairs
    ORDER BY Seq;
END
GO
