/**
 * Built-in coaching tips shipped with the code. They fill the tips library
 * and the coach screen whenever no system tips have been added to the
 * database, so a new installation never shows an empty library. Admins can
 * still add their own system tips; once any exist, those are shown instead.
 */
export type DefaultCoachTip = {
  key: string;
  theme:
    | "PUNCTUALITY"
    | "TEAMWORK"
    | "CUSTOMER_SERVICE"
    | "CLEANLINESS"
    | "FOOD_SAFETY"
    | "COMMUNICATION"
    | "PRESSURE_HANDLING"
    | "PERSONAL_DISCIPLINE"
    | "SHIFT_READINESS"
    | "LEARNING"
    | "CONSISTENCY"
    | "RESPONSIBILITY";
  roleTarget: "ALL_EMPLOYEES" | "KITCHEN" | "SERVICE" | "CASHIER" | "DELIVERY" | "MANAGERS";
  en: { title: string; body: string };
  ar: { title: string; body: string };
};

export const DEFAULT_COACH_TIPS: readonly DefaultCoachTip[] = [
  {
    key: "arrive-ten-minutes-early",
    theme: "PUNCTUALITY",
    roleTarget: "ALL_EMPLOYEES",
    en: { title: "Arrive ten minutes early", body: "Plan to reach the branch ten minutes before your shift. Traffic surprises happen, and the extra minutes let you change, clock in and start calmly." },
    ar: { title: "احضر قبل موعدك بعشر دقائق", body: "خطّط للوصول إلى الفرع قبل ورديتك بعشر دقائق. الازدحام وارد، والدقائق الإضافية تتيح لك تبديل ملابسك وتسجيل حضورك والبدء بهدوء." },
  },
  {
    key: "tell-your-manager-early",
    theme: "RESPONSIBILITY",
    roleTarget: "ALL_EMPLOYEES",
    en: { title: "If you will be late, say so early", body: "Message your manager as soon as you know you will be late or absent. Early notice lets the team cover your station instead of scrambling." },
    ar: { title: "إذا كنت ستتأخر، أبلغ مبكرًا", body: "راسل مديرك فور علمك بأنك ستتأخر أو تغيب. الإبلاغ المبكر يتيح للفريق ترتيب تغطية مكانك دون ارتباك." },
  },
  {
    key: "check-your-schedule",
    theme: "SHIFT_READINESS",
    roleTarget: "ALL_EMPLOYEES",
    en: { title: "Check tomorrow's schedule tonight", body: "Look at your schedule the evening before. Knowing your start time and station in advance avoids missed shifts and last-minute confusion." },
    ar: { title: "راجع جدول الغد من اليوم", body: "راجع جدولك في الليلة السابقة. معرفة موعد البداية ومكانك مسبقًا تمنع الغياب غير المقصود والارتباك في اللحظات الأخيرة." },
  },
  {
    key: "greet-within-a-minute",
    theme: "CUSTOMER_SERVICE",
    roleTarget: "SERVICE",
    en: { title: "Greet every guest within a minute", body: "Make eye contact and say hello as soon as guests sit down, even if you are busy. A quick \"I'll be right with you\" keeps them patient." },
    ar: { title: "رحّب بالضيف خلال دقيقة", body: "ابتسم ورحّب بالضيف فور جلوسه حتى لو كنت مشغولًا. عبارة بسيطة مثل \"دقيقة وأكون معك\" تجعل انتظاره مريحًا." },
  },
  {
    key: "repeat-the-order",
    theme: "COMMUNICATION",
    roleTarget: "SERVICE",
    en: { title: "Repeat the order back", body: "Read the order back to the guest before sending it to the kitchen, especially changes and allergies. It prevents most remakes and complaints." },
    ar: { title: "كرر الطلب على الضيف", body: "أعد قراءة الطلب على الضيف قبل إرساله إلى المطبخ، خاصة التعديلات والحساسية من أطعمة معينة. يمنع ذلك أغلب المرتجعات والشكاوى." },
  },
  {
    key: "handle-complaints-calmly",
    theme: "PRESSURE_HANDLING",
    roleTarget: "SERVICE",
    en: { title: "Listen first when a guest complains", body: "Let the guest finish, apologise for the experience, and offer a clear next step. Call your manager if you cannot solve it yourself." },
    ar: { title: "استمع أولًا عند شكوى الضيف", body: "دع الضيف يكمل حديثه، واعتذر عن التجربة، واعرض عليه حلًا واضحًا. إذا لم تتمكن من حلها بنفسك، استدعِ المدير." },
  },
  {
    key: "wash-hands",
    theme: "FOOD_SAFETY",
    roleTarget: "KITCHEN",
    en: { title: "Wash hands between tasks", body: "Wash your hands for 20 seconds after handling raw meat, touching your face or phone, and after breaks. It is the simplest way to keep guests safe." },
    ar: { title: "اغسل يديك بين المهام", body: "اغسل يديك 20 ثانية بعد التعامل مع اللحوم النيئة، أو لمس وجهك أو هاتفك، وبعد الاستراحة. هذه أبسط طريقة لحماية الضيوف." },
  },
  {
    key: "label-and-date",
    theme: "FOOD_SAFETY",
    roleTarget: "KITCHEN",
    en: { title: "Label and date everything you store", body: "Write the item and the date on every container before it goes in the fridge. First in, first out: use the oldest stock first." },
    ar: { title: "اكتب الاسم والتاريخ على كل ما يُخزّن", body: "اكتب اسم الصنف وتاريخه على كل عبوة قبل وضعها في الثلاجة، واستخدم الأقدم أولًا." },
  },
  {
    key: "clean-as-you-go",
    theme: "CLEANLINESS",
    roleTarget: "ALL_EMPLOYEES",
    en: { title: "Clean as you go", body: "Wipe your station and put tools back after each task instead of leaving it all for closing. A clean station is faster and safer during the rush." },
    ar: { title: "نظّف أولًا بأول", body: "امسح مكانك وأعد الأدوات بعد كل مهمة بدلًا من تركها لنهاية الوردية. المكان النظيف أسرع وأكثر أمانًا وقت الازدحام." },
  },
  {
    key: "help-your-neighbour",
    theme: "TEAMWORK",
    roleTarget: "ALL_EMPLOYEES",
    en: { title: "Offer help when you are free", body: "When your station is under control, ask a teammate if they need a hand. Busy shifts go smoother when the whole team moves together." },
    ar: { title: "اعرض المساعدة عندما يتاح لك الوقت", body: "عندما يكون عملك منظمًا، اسأل زميلك إن كان يحتاج إلى مساعدة. تمر الورديات المزدحمة بسهولة أكبر عندما يعمل الفريق معًا." },
  },
  {
    key: "handover-notes",
    theme: "COMMUNICATION",
    roleTarget: "ALL_EMPLOYEES",
    en: { title: "Hand over before you leave", body: "Tell the next shift what is running low, what is pending and any guest issue. Two minutes of handover saves an hour of confusion." },
    ar: { title: "سلّم الوردية قبل المغادرة", body: "أبلغ الوردية التالية بما أوشك على النفاد، وما لم يكتمل، وأي مشكلة مع ضيف. دقيقتان من التسليم توفران ساعة من الارتباك." },
  },
  {
    key: "count-the-drawer",
    theme: "RESPONSIBILITY",
    roleTarget: "CASHIER",
    en: { title: "Count the drawer at the start and end", body: "Count your cash drawer with your manager at the start and end of every shift, and record any difference straight away." },
    ar: { title: "راجع الدرج في البداية والنهاية", body: "راجع درج النقدية مع مديرك في بداية كل وردية ونهايتها، وسجّل أي فرق فورًا." },
  },
  {
    key: "double-check-address",
    theme: "CUSTOMER_SERVICE",
    roleTarget: "DELIVERY",
    en: { title: "Confirm the address before you leave", body: "Check the address and phone number, and that the order is complete and sealed, before leaving the branch. Call the customer if anything is unclear." },
    ar: { title: "تأكد من العنوان قبل الانطلاق", body: "راجع العنوان ورقم الهاتف، وتأكد من أن الطلب كامل ومغلق جيدًا قبل مغادرة الفرع. إذا كان هناك ما هو غير واضح، اتصل بالعميل." },
  },
  {
    key: "ride-safely",
    theme: "PERSONAL_DISCIPLINE",
    roleTarget: "DELIVERY",
    en: { title: "Safety comes before speed", body: "Wear your helmet and follow traffic rules. A late order can be fixed; an accident cannot." },
    ar: { title: "السلامة قبل السرعة", body: "ارتدِ الخوذة والتزم بقواعد المرور. يمكن تعويض الطلب المتأخر، ولا يمكن تعويض الحادث." },
  },
  {
    key: "learn-one-thing",
    theme: "LEARNING",
    roleTarget: "ALL_EMPLOYEES",
    en: { title: "Learn one new thing each week", body: "Ask a senior colleague to show you one new dish, station or procedure every week. Small steps build the skills that lead to promotion." },
    ar: { title: "تعلّم شيئًا جديدًا كل أسبوع", body: "اطلب من زميل أكثر خبرة أن يعلّمك طبقًا أو مهمة أو إجراءً جديدًا كل أسبوع. الخطوات الصغيرة تبني المهارات التي تقودك إلى الترقية." },
  },
  {
    key: "steady-attendance",
    theme: "CONSISTENCY",
    roleTarget: "ALL_EMPLOYEES",
    en: { title: "Consistency builds trust", body: "Coming on time every shift matters more than one perfect day. Managers notice steady attendance when planning raises and better shifts." },
    ar: { title: "الالتزام يبني الثقة", body: "الحضور في الموعد كل وردية أهم من يوم واحد مثالي. يلاحظ المديرون الالتزام عند التخطيط للزيادات والورديات الأفضل." },
  },
  {
    key: "recognise-the-team",
    theme: "TEAMWORK",
    roleTarget: "MANAGERS",
    en: { title: "Recognise good work out loud", body: "Thank team members by name for specific things they did well, in front of the team. Recognition costs nothing and keeps good people." },
    ar: { title: "اشكر العمل الجيد أمام الجميع", body: "اشكر أفراد الفريق بالاسم على عمل محدد أتقنوه، وأمام زملائهم. التقدير لا يكلف شيئًا ويحافظ على المتميزين." },
  },
  {
    key: "fair-schedules",
    theme: "RESPONSIBILITY",
    roleTarget: "MANAGERS",
    en: { title: "Publish schedules early and fairly", body: "Share next week's schedule a few days ahead and rotate weekend and night shifts. Predictable, fair schedules reduce lateness and absence." },
    ar: { title: "انشر الجداول مبكرًا وبعدالة", body: "شارك جدول الأسبوع التالي قبل موعده بأيام، ووزّع ورديات نهاية الأسبوع والليل بالتناوب. الجداول الواضحة والعادلة تقلل التأخير والغياب." },
  },
];

export type CoachTipView = {
  id: string;
  title: string;
  body: string;
  theme: string;
  roleTarget: string;
  active: boolean;
  isSystemDefault: boolean;
  builtIn: true;
};

/** Built-in tips in the reader's language, shaped like a CoachTip row. */
export function defaultCoachTips(locale: string | null | undefined): CoachTipView[] {
  const arabic = typeof locale === "string" && locale.toLowerCase().startsWith("ar");
  return DEFAULT_COACH_TIPS.map((tip) => ({
    id: `builtin-${tip.key}`,
    title: arabic ? tip.ar.title : tip.en.title,
    body: arabic ? tip.ar.body : tip.en.body,
    theme: tip.theme,
    roleTarget: tip.roleTarget,
    active: true,
    isSystemDefault: true,
    builtIn: true,
  }));
}
