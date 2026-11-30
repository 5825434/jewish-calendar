# הפעלת חשבונות וסנכרון Google

האתר יכול לפעול כאורח גם ללא Supabase. כדי להפעיל את מסך החשבון צריך פרויקט Supabase ופרויקט Google Cloud עם Google Calendar API פעיל. הגרסה השולחנית ממשיכה לעבוד מקומית. חשבונות וסנכרון מוצעים בגרסת הדפדפן.

## Supabase וכניסה

1. קישור ה־CLI לפרויקט באמצעות `supabase link --project-ref PROJECT_REF`, והחלת המיגרציות באמצעות `supabase db push`.
2. פתיחת OAuth Web Client ב־Google Cloud והוספת כתובת החזרה של ספק Google ב־Supabase Auth. הכתובת הרגילה היא `https://PROJECT_REF.supabase.co/auth/v1/callback`.
3. הפעלת ספק Google ב־Supabase Authentication והגדרת מזהה הלקוח והסוד שם. ב־URL Configuration יש לאשר את כתובת האתר המדויקת, כולל נתיב GitHub Pages והלוכסן האחרון. לצורך פיתוח אפשר לאשר גם `http://localhost:5173/jewish-calendar/`.
4. הגדרת `VITE_SUPABASE_URL` ו־`VITE_SUPABASE_PUBLISHABLE_KEY` ב־`.env.local` לפיתוח וב־Actions → Variables במאגר עבור GitHub Pages. המפתח הזה מיועד לדפדפן. שכבת RLS מבודדת נתונים בין חשבונות.

## הרשאה נפרדת ליומן

1. הגדרת OAuth Web Client עבור Calendar API. הסקופים המבוקשים הם `calendar.calendarlist.readonly` ו־`calendar.events`. כתובת החזרה היא `https://PROJECT_REF.supabase.co/functions/v1/google-calendar`, או הכתובת המוגדרת במפורש ב־`GOOGLE_CALENDAR_REDIRECT_URI`.
2. הגדרת סודות הפונקציה באמצעות Supabase Dashboard או `supabase secrets set --env-file ABSOLUTE_PRIVATE_FILE`. יש לשמור את קובץ הסודות מחוץ למאגר. ההגדרות הן `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET` ו־`CALENDAR_WEB_URLS` (כתובות אתר מדויקות, מופרדות בפסיק). Supabase מספק את פרטי ההתחברות הפנימיים לפונקציה.
3. פריסה באמצעות `supabase functions deploy google-calendar`. הפונקציה מאמתת את משתמש Supabase בכל בקשת POST. נתיב החזרה הציבורי מקבל מזהה חד־פעמי שמימושו דורש התחברות לאותו חשבון שפתח את הבקשה.
4. ב־Google Cloud, אישור המשתמשים הרלוונטיים ב־OAuth consent screen. פרסום לקהל חיצוני וסנכרון ממושך תלויים במצב האפליקציה ובהליכי האימות של Google.

## שימוש ובדיקת קבלה

- מסך **חשבון** מאפשר ייבוא מפורש ממצב אורח, שמירה בענן וטעינה למכשיר אחר. אם המידע בענן השתנה, מוצגת בחירה לפני החלפת אחד העותקים. כדי להעביר קישורים לאירועי Google בין מכשירים, יש לשמור את העותק בענן לאחר סנכרון ולטעון אותו במכשיר השני.
- תחת **Google Calendar** נותנים הרשאה נפרדת ובוחרים יומן שיש למשתמש הרשאת כתיבה אליו. אפשר לסנכרן יומנים שונים בנפרד. לחיצה על **סנכרון עכשיו** מייבאת אירועים נתמכים ומעדכנת אירועים שכבר קושרו. כדי לשלוח אירוע מקומי ל־Google בפעם הראשונה בוחרים אותו במפורש.
- אירועים חד־פעמיים בטווח יום אחד נתמכים. מסתנכרנים כותרת, תיאור, יום ושעת התחלה. משך אירוע קיים נשמר כאשר משנים את שעת ההתחלה, ולאירוע חדש עם שעה מוגדרות 30 דקות. משימות, תזכורות מקומיות ואירועים חוזרים נשארים בלוח היהודי.
- בדיקת קבלה לאחר הפריסה דורשת חשבון Google ויומן בדיקה. יש לבדוק התחברות והרשאת Calendar בנפרד, שמירה בחשבון ושחזור במכשיר שני, ייבוא וייצוא אירוע, שינוי שעות שונות בשני הצדדים, בחירה ידנית, מחיקה וביטול הרשאה.
