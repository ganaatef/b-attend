# TeamLano | تجهيز Google Play

**تحديث 25 ديسمبر 2026 | قرار المراجعة: جاهز للتجهيز، غير معتمد للنشر العام حتى بناء النسخة الموقعة وفحصها.**

## النسخة الصحيحة

- GitHub: https://github.com/ganaatef/b-attend
- مصدر الإصدار الحالي هو `integration/face-liveness`، وليس `main`.
- الإنتاج المؤكد على Vercel: `2ab6b6d6ff052c1f68ff58e07bded61172b31393`، نشر READY.
- `mobile/pubspec.yaml` في الإنتاج: 1.1.2+24. فرع main وقت الفحص 1.0.8+9 باسم B-Attend؛ لا تبنِ منه.
- لا تغيّر applicationId `app.battend.staff` ولا مفتاح الرفع الحالي.
- بعد دمج إصلاحات الأداء المعتمدة، اختَر versionName مناسبًا (1.1.3 المقترح لإصلاحات الأداء فقط)، وversionCode أكبر من **أعلى رقم سبق رفعه في Play Console**، وليس من 24 فقط.
- احتفظ بالرابط https://b-attend.vercel.app حتى يصبح الدومين النهائي متاحًا ومربوطًا ومؤكدًا.

## تجهيز ملف التطبيق (مسؤول البناء Claude)

1. خذ أحدث commit من فرع الإنتاج بعد مراجعة/دمج إصلاحات الأداء، ولا ترجع تغييرات أي فرع آخر.
2. Flutter stable مطابق للمشروع؛ راجع `flutter doctor`، وتحقق من Android SDK/R8/Gradle. تحقق من API 36 أو أعلى داخل الـ AAB نفسه وليس من README.
3. استخدم مفتاح الرفع الحالي المحفوظ بشكل آمن. لا تستخدم debug signing، ولا تنشئ مفتاحًا بديلًا ولا ترسله في محادثة. وجود `mobile/android/key.properties` وحده لا يثبت صحة التوقيع؛ طابق بصمة شهادته مع Upload certificate في Play Console.
4. مرّر إعدادات Android Firebase الفعلية (API key / App ID / sender ID / project ID). تُقرأ من إعدادات المشروع لا من نص عشوائي. متغير السيرفر FIREBASE_SERVICE_ACCOUNT موجود للإنتاج، لكن وجوده لا يثبت تسليم الإشعارات. عدم ضبط الأربع قيم يعطّل push في التطبيق بصمت.
5. لا تشغّل Play Integrity إلزاميًا قبل ضبطه واختباره من نسخة مثبتة من Google Play. متغيرات التحقق الخاصة به لم تظهر في إعدادات الإنتاج أثناء المراجعة. لا تستخدم AWS أو SMS مدفوعين بدون موافقة.
6. في بيئة بناء Claude فقط: نفّذ `flutter pub get` ثم `flutter analyze` و`flutter test`. ابنِ AAB release موقَّع وAPK release للمراجعة على الهاتف، باستخدام API_BASE_URL الصحيح والإعدادات الفعلية. `flutter build appbundle --release` و`flutter build apk --release` مع dart-defines؛ لا تحفظ أي سر أو مفتاح في GitHub. لا تستخدم GitHub Actions.
7. افحص الـ AAB بواسطة bundletool وjarsigner: package، target SDK، versionCode، signing certificate، 64-bit، 16 KB page-size support ومطابقة المكتبات الأصلية. افحص الـ merged manifest للكاميرا والموقع والإشعارات والأذونات؛ لا صلاحية background location. Android exact alarm هنا SCHEDULE_EXACT_ALARM وليس USE_EXACT_ALARM؛ لازم يشتغل التطبيق حتى إن رفض المستخدم الإذن.
8. سجّل SHA-256 لكل ملف، git commit الكامل وتوقيت البناء. سلّم الملفين ونتيجة الفحص، ولا ترفع للإنتاج أو Google Play العام بدون اعتماد.

## اختبار الهاتف قبل الإطلاق

لا تستخدم موظفًا حقيقيًا أو بيانات شركة حقيقية. حساب مراجعة جديد في شركة اختبار بصلاحية موظف وتفعيل هاتف مناسب.
- بدء بارد وبدء دافئ، الدخول بالموبايل والباسورد، أول تغيير للباسورد، الإغلاق وإعادة الفتح.
- تأكد من عرض الرئيسية فور وصول البيانات الأساسية؛ تبديل التبويبات لا يعيد تحميل كل الشاشات معًا. قياس time-to-first-content في الشبكة العادية وشبكة ضعيفة.
- حضور داخل الفرع وخارجه، وردية ليلية، رفض GPS/إذن الإشعارات، انقطاع الشبكة وعودة الاتصال. تأكد عدم تكرار البصمة.
- الطلبات، الجدول، المهام، الإجازة، السلفة، الموافقات، الراتب وفق صلاحيات الشركة. إشعار FCM وهو مفتوح ومغلق وتسجيل الخروج.
- كلا اللغتين، RTL، Android 13+ وجهاز متوسط الإمكانيات. لقطات حقيقية؛ لا تُعرض بيانات شخصية أو أجور حقيقية.
- إذا فشل مسار حضور أو الجلسة أو الخصوصية أو Push فحصه وأعد إصدارًا جديدًا؛ لا تنشر نسخة غير مطابقة.

## Play Console

- الاسم: TeamLano. الفئة المقترحة Business. تطبيق الموظف لشركات مشتركة، لا يدّعي أن التسجيل مفتوح لأي فرد.
- Policy: https://b-attend.vercel.app/legal/privacy (HTTP 200 وقت الفحص)
- Terms: https://b-attend.vercel.app/legal/terms (200)
- Data requests: https://b-attend.vercel.app/legal/data-requests (200). الصفحة العامة تشرح الطلب؛ يجب التحقق من إمكانية إرسال الطلب بعد الدخول ومن وجود رابط واضح داخل التطبيق. من لا يستطيع الدخول يمكنه التواصل مع HR أو دعم TeamLano.
- راجع بيانات المطور القانونية ووسيلة الدعم في Play Console؛ لا تختر أسماء شركة غير مؤكدة.
- App access: الحسابات ينشئها صاحب الشركة، لذلك وفر حساب موظف تجريبي فعّالًا وشرح الدخول للمراجع دون نشر بيانات الدخول أو مفاتيح.
- Data safety: راجع **النسخة الموقعة والكود الفعلي**. الفئات التي يلزم تدقيقها: الاسم والهاتف والبريد ومعرّف المستخدم، بيانات الوظيفة، الموقع الدقيق لحظة الحضور، معرّف جهاز/رمز إشعار، الملفات والصور والمرفقات (ومنها شهادات مرضية)، بيانات الراتب والطلبات عند تفعيلها. الغرض تشغيل الوظائف وإدارة العمل والأمان/الإشعارات. النقل مشفر HTTPS. حدد الإجابة عن المشاركة بحسب تدفق البيانات ومزوّدي الخدمة وتعريف Google للمشاركة (لا تخمّن). لا إعلان مخصص ولا ادعاء عدم جمع البيانات. راجع سياسة الاحتفاظ والحذف مع المحامي.
- Google Play: https://support.google.com/googleplay/android-developer/answer/11926878 | https://support.google.com/googleplay/android-developer/answer/18977446 | https://support.google.com/googleplay/android-developer/answer/13327111 | https://support.google.com/googleplay/android-developer/answer/16558241
- استخدم أصول المتجر المرفقة: أيقونة 512×512 وشعار Feature Graphic 1024×500. أضف على الأقل لقطتين حقيقيتين من التطبيق النهائي (الرئيسية/الطلبات أو الجدول). لا تستخدم صور B-Attend القديمة ولا صورًا تخيلية.
- بعد اعتماد صاحب المشروع، ارفع AAB إلى المسار المناسب داخل Play Console حسب نوع الحساب ومتطلبات جوجل التي تظهر له؛ لا ننشر مباشرة اعتمادًا على كون الكود موجودًا.

## بيانات متجر Google Play (عربي)

**اسم التطبيق:** TeamLano

**الوصف القصير:** حضور وانصراف وورديات وطلبات ومهام الموظفين في مكان واحد.

**الوصف الكامل:**
TeamLano هو تطبيق الموظف للشركات التي تستخدم منصة TeamLano لإدارة فرق العمل.

- سجل الحضور والانصراف وفق قواعد شركتك والتحقق من الموقع عند التسجيل.
- ابقَ على اطلاع بجدول وردياتك وسجل حضورك.
- قدّم طلب إجازة أو سلفة أو وقت إضافي، وتابع حالة الطلب.
- تابع المهام والإعلانات والتنبيهات الخاصة بعملك.
- راجع تفاصيل راتبك إذا أتاحت شركتك هذه الميزة.
- يدعم العربية والإنجليزية، بما يتناسب مع فرق العمل المختلفة.

حساب الدخول توفره شركتك. بعض الخصائص تعتمد على إعدادات الشركة والصلاحيات. التطبيق لا يتتبع موقعك في الخلفية.

## Google Play listing (English)

**App name:** TeamLano

**Short description:** Attendance, shifts, employee requests and tasks in one place.

**Full description:**
TeamLano is the employee app for companies using the TeamLano workforce platform.

- Clock in and out according to your company's attendance rules, with location checks at the time of a punch.
- View your shifts and attendance history.
- Submit leave, salary advance and overtime requests and follow their status.
- Keep up with assigned tasks, company announcements and notifications.
- View payslip details when your employer enables this feature.
- Switch between Arabic and English.

Your account is provided by your employer. Availability depends on company settings and permissions. TeamLano does not track your location in the background.

## نتيجة الفحص الحالية (قبل الإصلاح والتوقيع)

تم فحص branch/commit المنشور، النسخة الموجودة في pubspec، أذونات manifest المصدر، وسياسة الخصوصية والشروط وطلبات البيانات الحية، ووجود متغير Firebase من دون قراءة قيمته. 
لم يُبنَ أو يُرفع أي APK/AAB هنا بناءً على تفضيل أن Claude يبني النسخة الموقعة. لم يُختبر حساب أو هاتف فعلي، ولم تُراجع حالة Play Console أو بصمة المفتاح؛ فلا تعتبر هذه القائمة شهادة جاهزية نهائية.
