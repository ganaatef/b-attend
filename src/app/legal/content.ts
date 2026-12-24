/**
 * The privacy policy and terms, in both languages. They describe what the
 * product really does: change them together with it, and update LEGAL_UPDATED.
 */
export const LEGAL_UPDATED = "2026-12-24";

type Section = { title: string; text?: string; points?: string[]; link?: { href: string; label: string } };
export type LegalDocument = { title: string; intro: string; sections: Section[] };
type Bilingual = Record<"ar" | "en", LegalDocument>;

export const PRIVACY: Bilingual = {
  ar: {
    title: "سياسة الخصوصية",
    intro: "توضّح هذه السياسة البيانات التي يجمعها TeamLano، وسبب جمعها، ومن يراها، وحقوقك فيها.",
    sections: [
      { title: "1. من المسؤول عن البيانات", text: "الشركة التي تعمل بها هي المسؤولة عن بيانات موظفيها، وهي التي تقرر ما يُسجَّل ومن يراه. يعالج TeamLano هذه البيانات نيابة عنها لتشغيل الخدمة. أما البيانات التي ترسلها إلينا من موقعنا لطلب حساب أو للتواصل، فنحن المسؤولون عنها." },
      {
        title: "2. البيانات التي نجمعها",
        points: [
          "بيانات الشركة: الاسم والنشاط والفروع وبيانات صاحب الحساب والاشتراك.",
          "بيانات الموظف التي تدخلها شركته: الاسم والهاتف والوظيفة والفرع والعقد، والمستندات التي تُرفع إلى ملفه.",
          "بيانات الحضور: وقت الحضور والانصراف، وموقع الهاتف لحظة التسجيل، وبعده عن الفرع.",
          "معرّف الهاتف، لربط كل موظف بهاتف واحد.",
          "الطلبات والمهام والإجازات، ومنها أي شهادة طبية يرفقها الموظف بطلب إجازة مرضية.",
          "بيانات الراتب: الراتب الأساسي والإضافات والخصومات والتأمينات والضرائب، إذا استخدمت الشركة الرواتب.",
          "سجل التغييرات داخل النظام، ورسائل الدعم الفني.",
        ],
      },
      { title: "3. ما لا نجمعه", text: "لا يتتبع التطبيق موقعك خارج لحظة التسجيل، ولا يخزّن بصمة إصبع أو صورة وجه للتحقق. نص المفكرة الشخصية يبقى على هاتفك. وعلى آيفون تُرسل مواعيد تنبيهاتها وحدها إلى خادمنا ليصل التنبيه." },
      {
        title: "4. لماذا نستخدم البيانات",
        points: ["تسجيل الحضور والتحقق من أنه من داخل الفرع.", "إدارة الورديات والطلبات والمهام وملفات الموظفين.", "إعداد التقارير وكشوف الرواتب التي تراجعها الشركة.", "إرسال إشعارات العمل، والرد على طلبات الدعم.", "حماية الحسابات واكتشاف إساءة الاستخدام."],
      },
      { title: "5. أساس استخدام البيانات", text: "تستخدم شركتك هذه البيانات لتنفيذ علاقة العمل، وللوفاء بما يلزمها به القانون، أو بموافقتك حيث يطلبها القانون. يمكنك سحب إذن الموقع أو الإشعارات من إعدادات هاتفك، لكن تسجيل الحضور من الهاتف يحتاج إلى إذن الموقع." },
      {
        title: "6. من يرى البيانات",
        points: ["الموظف يرى بياناته.", "المدير يرى الفرق التابعة له فقط، وعرض الرواتب صلاحية منفصلة تحددها الشركة.", "صاحب الشركة ومن يفوّضه يرون بيانات الشركة.", "فريق TeamLano لا يطّلع على بيانات شركة إلا لحل مشكلة أو تقديم دعم تطلبه، أو إذا ألزمه القانون."],
      },
      { title: "7. مزودو الخدمة", text: "نستخدم مزودين لاستضافة الموقع وقاعدة البيانات، وتمر الإشعارات عبر خدمات Google أو Apple أو المتصفح حسب نوع الهاتف. قد توجد خوادم هؤلاء المزودين خارج مصر. لا نبيع البيانات، ولا نشاركها لأغراض إعلانية." },
      { title: "8. ملفات الارتباط", text: "يستخدم الموقع ملفات ارتباط ضرورية فقط: لإبقائك مسجلًا للدخول ولحفظ اللغة. لا نستخدم ملفات إعلانية أو أدوات تتبع." },
      { title: "9. مدة الاحتفاظ", text: "نحتفظ ببيانات الشركة طوال استخدامها للخدمة. بعد انتهاء الاشتراك يمكنها طلب نسخة من بياناتها خلال 180 يومًا، ويمكنها طلب حذفها في أي وقت. قد نحتفظ بما يلزمنا القانون بحفظه." },
      { title: "10. حقوقك", text: "يمكنك طلب نسخة من بياناتك أو تصحيحها أو حذفها. إذا كنت موظفًا، تنظر شركتك في الطلب لأن بعض السجلات قد يلزم حفظها قانونًا. ويمكنك تقديم شكوى إلى مركز حماية البيانات الشخصية.", link: { href: "/legal/data-requests", label: "كيف ترسل الطلب" } },
      { title: "11. حماية البيانات", text: "ينتقل الاتصال مشفرًا، وتُفصل بيانات كل شركة عن غيرها، ويخضع الدخول لصلاحيات، ويُحفظ سجل بالتغييرات المهمة. لا توجد وسيلة آمنة تمامًا. إذا وقع اختراق يمس بياناتك، نُبلغ شركتك والجهة المختصة في المواعيد التي يحددها القانون." },
      { title: "12. صغار السن", text: "الخدمة موجهة إلى الشركات وموظفيها، وليست للأطفال. إذا سجّلت الشركة عاملًا دون 18 عامًا وفق قانون العمل، فعليها الحصول على موافقة ولي أمره حيث يطلبها القانون." },
      { title: "13. تعديل السياسة", text: "إذا غيّرنا هذه السياسة تغييرًا جوهريًا، نُبلغ أصحاب الحسابات قبل العمل بها. يظهر تاريخ آخر تحديث أعلى الصفحة." },
      { title: "14. التواصل", text: "لأي سؤال عن خصوصيتك:", link: { href: "/contact", label: "تواصل معنا" } },
    ],
  },
  en: {
    title: "Privacy Policy",
    intro: "This policy explains what data TeamLano collects, why, who sees it, and your rights over it.",
    sections: [
      { title: "1. Who is responsible for the data", text: "The company you work for is responsible for its employees' data, and decides what is recorded and who sees it. TeamLano processes that data on the company's behalf to run the service. For details you send us from our own site, to ask for an account or to contact us, we are responsible." },
      {
        title: "2. What we collect",
        points: [
          "Company details: name, activity, branches, and the account holder's and subscription details.",
          "Employee details entered by the company: name, phone, job, branch, contract, and documents uploaded to the employee's file.",
          "Attendance: clock-in and clock-out times, the phone's location at the moment of the punch, and its distance from the branch.",
          "A phone identifier, to tie each employee to one phone.",
          "Requests, tasks and leave, including any medical certificate an employee attaches to a sick leave request.",
          "Pay details: base salary, additions, deductions, insurance and tax, if the company uses payroll.",
          "A history of changes inside the system, and support messages.",
        ],
      },
      { title: "3. What we do not collect", text: "The app does not follow your location outside the moment of a punch, and does not store a fingerprint or a face image for verification. What you write in the personal notebook stays on your phone. On iPhone, only its reminder times are sent to our server so the reminders can arrive." },
      {
        title: "4. Why we use the data",
        points: ["To record attendance and check it was inside the branch.", "To run shifts, requests, tasks and employee files.", "To prepare reports and payroll sheets that the company reviews.", "To send work notifications and answer support requests.", "To protect accounts and detect misuse."],
      },
      { title: "5. The basis for using the data", text: "Your company uses this data to carry out the employment relationship, to meet its legal duties, or with your consent where the law requires it. You can withdraw location or notification permission in your phone's settings, but clocking in from the phone needs location." },
      {
        title: "6. Who sees the data",
        points: ["Employees see their own data.", "Managers see only their own teams, and viewing salaries is a separate permission the company sets.", "The company owner, and anyone the owner authorises, see the company's data.", "The TeamLano team looks at a company's data only to fix a problem or give support it asked for, or when the law requires it."],
      },
      { title: "7. Service providers", text: "We use providers to host the site and the database, and notifications pass through Google, Apple or the browser's service, depending on the phone. Their servers may be outside Egypt. We do not sell data or share it for advertising." },
      { title: "8. Cookies", text: "The site uses only necessary cookies: to keep you signed in and to remember your language. We use no advertising cookies or tracking tools." },
      { title: "9. How long we keep it", text: "We keep a company's data while it uses the service. After the subscription ends it can ask for a copy within 180 days, and it can ask for deletion at any time. We may keep what the law requires us to keep." },
      { title: "10. Your rights", text: "You can ask for a copy of your data, a correction or its deletion. If you are an employee, your company considers the request, because some records may have to be kept by law. You can also complain to Egypt's Personal Data Protection Center.", link: { href: "/legal/data-requests", label: "How to send a request" } },
      { title: "11. Protecting the data", text: "Connections are encrypted, each company's data is kept apart from the others, access depends on permissions, and important changes are logged. No method is completely secure. If a breach affects your data, we tell your company and the competent authority within the times the law sets." },
      { title: "12. Minors", text: "The service is for companies and their employees, not for children. A company that registers a worker under 18, as labour law allows, must obtain a guardian's consent where the law requires it." },
      { title: "13. Changes to this policy", text: "If we make an important change, we tell account holders before it takes effect. The date of the last update is at the top of the page." },
      { title: "14. Contact", text: "For any question about your privacy:", link: { href: "/contact", label: "Contact us" } },
    ],
  },
};

export const TERMS: Bilingual = {
  ar: {
    title: "شروط الخدمة",
    intro: "تنظّم هذه الشروط استخدام الشركات لخدمة TeamLano. باستخدام الخدمة، توافق عليها نيابة عن شركتك.",
    sections: [
      { title: "1. الخدمة", text: "TeamLano خدمة عبر الإنترنت لإدارة الحضور والورديات والطلبات والمهام وملفات الموظفين وإعداد كشوف الرواتب." },
      { title: "2. الحساب", points: ["من ينشئ الحساب يؤكد أن له صلاحية تمثيل شركته.", "الشركة مسؤولة عن سرية بيانات الدخول، وعما يتم من حساباتها.", "أبلغنا فورًا إذا اكتشفت دخولًا غير مصرح به."] },
      { title: "3. بياناتك ملكك", text: "تظل بيانات شركتك وموظفيك ملكًا لها. نستخدمها لتقديم الخدمة فقط، وفق سياسة الخصوصية.", link: { href: "/legal/privacy", label: "سياسة الخصوصية" } },
      { title: "4. مسؤولية الشركة تجاه موظفيها", points: ["إبلاغ الموظفين بتسجيل الحضور وموقع الهاتف لحظة التسجيل، والحصول على أي موافقة يطلبها القانون.", "إدخال بيانات صحيحة ومراجعتها.", "الالتزام بقانون العمل وقوانين حماية البيانات."] },
      { title: "5. الرواتب والتأمينات والضرائب", text: "يحسب النظام الأرقام من سجل الحضور والإعدادات التي تدخلها الشركة. الشركة ومحاسبها مسؤولون عن مراجعة كل كشف قبل اعتماده وصرفه. لا يُعد النظام بديلًا عن المشورة المحاسبية أو القانونية." },
      { title: "6. الاستخدام المقبول", points: ["لا تحاول الوصول إلى بيانات شركة أخرى أو تعطيل الخدمة.", "لا ترفع ملفات ضارة أو محتوى مخالفًا للقانون.", "لا تنسخ البرنامج، ولا تستخرج كوده المصدري."] },
      { title: "7. الاشتراك والدفع", text: "الأسعار المعلنة في صفحة الأسعار شهرية بالجنيه المصري وحسب عدد الموظفين. إذا تأخر السداد، تبدأ فترة سماح ثم قد يُوقف الحساب. المبالغ المدفوعة لا تُرد إلا في الحالات التي يوجبها القانون.", link: { href: "/pricing", label: "الأسعار" } },
      { title: "8. التجربة المجانية", text: "للتجربة مدة وحدود معلنة في صفحة الأسعار. تنتهي دون أي خصم إذا لم تشترك." },
      { title: "9. تغيير الأسعار", text: "نُبلغك بأي سعر جديد قبل تطبيقه بثلاثين يومًا على الأقل، ويمكنك إنهاء الاشتراك قبل ذلك." },
      { title: "10. توفر الخدمة", text: "نعمل على إبقاء الخدمة متاحة، وقد تتوقف للصيانة أو لأسباب خارجة عن إرادتنا. تُقدَّم الخدمة بحالتها الحالية في الحدود التي يسمح بها القانون." },
      { title: "11. الملكية الفكرية", text: "برنامج TeamLano واسمه وشعاره وتصميمه ملك لنا. يمنحك الاشتراك حق استخدام الخدمة خلال مدته، ولا ينقل إليك ملكيتها." },
      { title: "12. السرية", text: "يحافظ كل طرف على سرية المعلومات غير المعلنة التي يعرفها عن الآخر، ولا يكشفها إلا لمن يحتاج إليها لتقديم الخدمة أو إذا ألزمه القانون." },
      { title: "13. حدود المسؤولية", text: "في الحدود التي يسمح بها القانون، لا نتحمل الأضرار غير المباشرة الناتجة عن استخدام الخدمة. ولا يتجاوز إجمالي مسؤوليتنا ما دفعته الشركة خلال الاثني عشر شهرًا السابقة للواقعة." },
      { title: "14. التعويض", text: "تتحمل الشركة المطالبات الناتجة عن مخالفتها لهذه الشروط أو للقانون أو لحقوق الغير." },
      { title: "15. القوة القاهرة", text: "لا يتحمل أي طرف مسؤولية تأخير أو توقف سببه ظرف خارج إرادته، مثل انقطاع عام للإنترنت أو الكهرباء أو كارثة طبيعية أو قرار حكومي." },
      { title: "16. إنهاء الاشتراك", text: "يمكن لأي من الطرفين إنهاء الاشتراك وفق شروطه. بعد الإنهاء يتوقف الاستخدام، ويمكن للشركة طلب نسخة من بياناتها خلال 180 يومًا." },
      { title: "17. تعديل الشروط", text: "نُبلغ أصحاب الحسابات بأي تعديل جوهري قبل العمل به بثلاثين يومًا على الأقل." },
      { title: "18. القانون المختص", text: "تخضع هذه الشروط لقوانين جمهورية مصر العربية، وتختص محاكم القاهرة بأي نزاع يتعلق بها." },
      { title: "19. أحكام عامة", text: "إذا بطل أحد هذه الشروط، تظل باقي الشروط سارية. وإذا وُقّع عقد منفصل بيننا وبين شركتك، تُقدَّم أحكامه عند الاختلاف." },
      { title: "20. التواصل", text: "لأي سؤال عن هذه الشروط:", link: { href: "/contact", label: "تواصل معنا" } },
    ],
  },
  en: {
    title: "Terms of Service",
    intro: "These terms govern a company's use of TeamLano. By using the service you accept them on your company's behalf.",
    sections: [
      { title: "1. The service", text: "TeamLano is an online service for attendance, shifts, requests, tasks, employee files and preparing payroll sheets." },
      { title: "2. The account", points: ["Whoever creates the account confirms they may act for their company.", "The company is responsible for keeping sign-in details private and for what is done from its accounts.", "Tell us at once if you find unauthorised access."] },
      { title: "3. Your data is yours", text: "Your company's and employees' data remains your company's property. We use it only to provide the service, as the privacy policy describes.", link: { href: "/legal/privacy", label: "Privacy Policy" } },
      { title: "4. The company's duties to its employees", points: ["Tell employees that attendance and the phone's location at the moment of a punch are recorded, and obtain any consent the law requires.", "Enter correct data and review it.", "Follow labour and data protection law."] },
      { title: "5. Payroll, insurance and tax", text: "The system calculates figures from attendance and the settings the company enters. The company and its accountant are responsible for reviewing every sheet before it is approved and paid. The system does not replace accounting or legal advice." },
      { title: "6. Acceptable use", points: ["Do not try to reach another company's data or disrupt the service.", "Do not upload harmful files or unlawful content.", "Do not copy the software or extract its source code."] },
      { title: "7. Subscription and payment", text: "The prices on the pricing page are monthly, in Egyptian pounds, and depend on the number of employees. If payment is late, a grace period begins, after which the account may be suspended. Fees are not refundable except where the law requires it.", link: { href: "/pricing", label: "Pricing" } },
      { title: "8. Free trial", text: "The trial has a length and limits shown on the pricing page. It ends without any charge if you do not subscribe." },
      { title: "9. Price changes", text: "We tell you about a new price at least thirty days before it applies, and you may end the subscription before then." },
      { title: "10. Availability", text: "We work to keep the service available; it may stop for maintenance or for reasons beyond our control. It is provided as it is, to the extent the law allows." },
      { title: "11. Intellectual property", text: "The TeamLano software, name, logo and design belong to us. A subscription lets you use the service while it lasts; it does not transfer ownership." },
      { title: "12. Confidentiality", text: "Each party keeps the other's non-public information confidential, and shares it only with those who need it to provide the service or when the law requires it." },
      { title: "13. Limits of liability", text: "To the extent the law allows, we are not liable for indirect damages from using the service. Our total liability does not exceed what the company paid in the twelve months before the event." },
      { title: "14. Indemnity", text: "The company bears claims that result from its breach of these terms, of the law or of others' rights." },
      { title: "15. Events beyond control", text: "Neither party is responsible for a delay or interruption caused by something beyond its control, such as a general internet or power failure, a natural disaster or a government decision." },
      { title: "16. Ending the subscription", text: "Either party may end the subscription under its terms. Use then stops, and the company can ask for a copy of its data within 180 days." },
      { title: "17. Changes to these terms", text: "We tell account holders about any important change at least thirty days before it takes effect." },
      { title: "18. Governing law", text: "These terms are governed by the laws of the Arab Republic of Egypt, and the courts of Cairo have jurisdiction over any dispute about them." },
      { title: "19. General", text: "If one of these terms is found invalid, the rest stay in force. If we and your company sign a separate contract, that contract prevails where they differ." },
      { title: "20. Contact", text: "For any question about these terms:", link: { href: "/contact", label: "Contact us" } },
    ],
  },
};
