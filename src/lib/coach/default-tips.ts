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
    ar: { title: "تعالَ قبل ميعادك بعشر دقايق", body: "خطّط إنك توصل الفرع قبل ورديتك بعشر دقايق. الزحمة واردة، والدقايق الزيادة تخليك تغيّر هدومك وتسجل حضورك وتبدأ براحة." },
  },
  {
    key: "tell-your-manager-early",
    theme: "RESPONSIBILITY",
    roleTarget: "ALL_EMPLOYEES",
    en: { title: "If you will be late, say so early", body: "Message your manager as soon as you know you will be late or absent. Early notice lets the team cover your station instead of scrambling." },
    ar: { title: "لو هتتأخر، بلّغ بدري", body: "ابعت لمديرك أول ما تعرف إنك هتتأخر أو هتغيب. التبليغ المبكر يخلّي الفريق يرتب تغطية مكانك بدل الارتباك وقت الشغل." },
  },
  {
    key: "check-your-schedule",
    theme: "SHIFT_READINESS",
    roleTarget: "ALL_EMPLOYEES",
    en: { title: "Check tomorrow's schedule tonight", body: "Look at your schedule the evening before. Knowing your start time and station in advance avoids missed shifts and last-minute confusion." },
    ar: { title: "راجع جدول بكرة من النهارده", body: "بص على جدولك من الليلة اللي قبلها. معرفة ميعاد البداية ومكانك مقدمًا تمنع الغياب غير المقصود والارتباك في آخر لحظة." },
  },
  {
    key: "greet-within-a-minute",
    theme: "CUSTOMER_SERVICE",
    roleTarget: "SERVICE",
    en: { title: "Greet every guest within a minute", body: "Make eye contact and say hello as soon as guests sit down, even if you are busy. A quick \"I'll be right with you\" keeps them patient." },
    ar: { title: "رحّب بالضيف خلال دقيقة", body: "ابتسم وسلّم على الضيف أول ما يقعد حتى لو مشغول. جملة بسيطة زي \"دقيقة وأكون معاك\" تخليه يستنى براحة." },
  },
  {
    key: "repeat-the-order",
    theme: "COMMUNICATION",
    roleTarget: "SERVICE",
    en: { title: "Repeat the order back", body: "Read the order back to the guest before sending it to the kitchen, especially changes and allergies. It prevents most remakes and complaints." },
    ar: { title: "كرر الطلب على الضيف", body: "اقرأ الطلب على الضيف قبل ما تبعته للمطبخ، خصوصًا التعديلات والحساسية من أكلات معينة. ده بيمنع أغلب الإرجاع والشكاوى." },
  },
  {
    key: "handle-complaints-calmly",
    theme: "PRESSURE_HANDLING",
    roleTarget: "SERVICE",
    en: { title: "Listen first when a guest complains", body: "Let the guest finish, apologise for the experience, and offer a clear next step. Call your manager if you cannot solve it yourself." },
    ar: { title: "اسمع الأول لما الضيف يشتكي", body: "سيب الضيف يكمل كلامه، اعتذر عن التجربة، واعرض عليه حل واضح. لو مش قادر تحلها بنفسك نادِ المدير." },
  },
  {
    key: "wash-hands",
    theme: "FOOD_SAFETY",
    roleTarget: "KITCHEN",
    en: { title: "Wash hands between tasks", body: "Wash your hands for 20 seconds after handling raw meat, touching your face or phone, and after breaks. It is the simplest way to keep guests safe." },
    ar: { title: "اغسل إيدك بين كل مهمة والتانية", body: "اغسل إيدك 20 ثانية بعد ما تمسك لحمة نيّة، أو تلمس وشك أو موبايلك، وبعد البريك. دي أبسط طريقة تحمي بيها الضيوف." },
  },
  {
    key: "label-and-date",
    theme: "FOOD_SAFETY",
    roleTarget: "KITCHEN",
    en: { title: "Label and date everything you store", body: "Write the item and the date on every container before it goes in the fridge. First in, first out: use the oldest stock first." },
    ar: { title: "اكتب الاسم والتاريخ على كل حاجة بتتخزن", body: "اكتب اسم الصنف وتاريخه على كل علبة قبل ما تدخل التلاجة، واستخدم الأقدم الأول." },
  },
  {
    key: "clean-as-you-go",
    theme: "CLEANLINESS",
    roleTarget: "ALL_EMPLOYEES",
    en: { title: "Clean as you go", body: "Wipe your station and put tools back after each task instead of leaving it all for closing. A clean station is faster and safer during the rush." },
    ar: { title: "نضّف أول بأول", body: "امسح مكانك ورجّع الأدوات بعد كل مهمة بدل ما تسيب كله لآخر الوردية. المكان النضيف أسرع وأأمن وقت الزحمة." },
  },
  {
    key: "help-your-neighbour",
    theme: "TEAMWORK",
    roleTarget: "ALL_EMPLOYEES",
    en: { title: "Offer help when you are free", body: "When your station is under control, ask a teammate if they need a hand. Busy shifts go smoother when the whole team moves together." },
    ar: { title: "لو فاضي، اعرض المساعدة", body: "لما يكون شغلك متظبط، اسأل زميلك لو محتاج مساعدة. الورديات الزحمة بتعدي أسهل لما الفريق كله يشتغل مع بعض." },
  },
  {
    key: "handover-notes",
    theme: "COMMUNICATION",
    roleTarget: "ALL_EMPLOYEES",
    en: { title: "Hand over before you leave", body: "Tell the next shift what is running low, what is pending and any guest issue. Two minutes of handover saves an hour of confusion." },
    ar: { title: "سلّم الوردية قبل ما تمشي", body: "قول للوردية اللي بعدك إيه اللي قرّب يخلص وإيه اللي لسه معلق وأي مشكلة مع ضيف. دقيقتين تسليم بيوفروا ساعة لخبطة." },
  },
  {
    key: "count-the-drawer",
    theme: "RESPONSIBILITY",
    roleTarget: "CASHIER",
    en: { title: "Count the drawer at the start and end", body: "Count your cash drawer with your manager at the start and end of every shift, and record any difference straight away." },
    ar: { title: "اعدّ الدرج في البداية والنهاية", body: "اعدّ درج الكاشير مع مديرك في بداية ونهاية كل وردية، وسجّل أي فرق فورًا." },
  },
  {
    key: "double-check-address",
    theme: "CUSTOMER_SERVICE",
    roleTarget: "DELIVERY",
    en: { title: "Confirm the address before you leave", body: "Check the address and phone number, and that the order is complete and sealed, before leaving the branch. Call the customer if anything is unclear." },
    ar: { title: "اتأكد من العنوان قبل ما تتحرك", body: "راجع العنوان ورقم التليفون، واتأكد إن الأوردر كامل ومقفول كويس قبل ما تخرج من الفرع. لو في حاجة مش واضحة كلّم العميل." },
  },
  {
    key: "ride-safely",
    theme: "PERSONAL_DISCIPLINE",
    roleTarget: "DELIVERY",
    en: { title: "Safety comes before speed", body: "Wear your helmet and follow traffic rules. A late order can be fixed; an accident cannot." },
    ar: { title: "السلامة قبل السرعة", body: "البس الخوذة والتزم بقواعد المرور. الأوردر المتأخر يتصلح، لكن الحادثة لأ." },
  },
  {
    key: "learn-one-thing",
    theme: "LEARNING",
    roleTarget: "ALL_EMPLOYEES",
    en: { title: "Learn one new thing each week", body: "Ask a senior colleague to show you one new dish, station or procedure every week. Small steps build the skills that lead to promotion." },
    ar: { title: "اتعلم حاجة جديدة كل أسبوع", body: "اطلب من زميل أقدم يعلمك طبق أو مهمة أو إجراء جديد كل أسبوع. الخطوات الصغيرة بتبني المهارات اللي توصلك للترقية." },
  },
  {
    key: "steady-attendance",
    theme: "CONSISTENCY",
    roleTarget: "ALL_EMPLOYEES",
    en: { title: "Consistency builds trust", body: "Coming on time every shift matters more than one perfect day. Managers notice steady attendance when planning raises and better shifts." },
    ar: { title: "الالتزام بيبني الثقة", body: "إنك تيجي في ميعادك كل وردية أهم من يوم واحد مثالي. المديرين بياخدوا بالهم من الالتزام لما يخططوا للزيادات والورديات الأفضل." },
  },
  {
    key: "recognise-the-team",
    theme: "TEAMWORK",
    roleTarget: "MANAGERS",
    en: { title: "Recognise good work out loud", body: "Thank team members by name for specific things they did well, in front of the team. Recognition costs nothing and keeps good people." },
    ar: { title: "اشكر على الشغل الكويس قدام الكل", body: "اشكر أفراد الفريق بالاسم على حاجة محددة عملوها كويس وقدام زمايلهم. التقدير مش بيكلف حاجة وبيحافظ على الناس الكويسة." },
  },
  {
    key: "fair-schedules",
    theme: "RESPONSIBILITY",
    roleTarget: "MANAGERS",
    en: { title: "Publish schedules early and fairly", body: "Share next week's schedule a few days ahead and rotate weekend and night shifts. Predictable, fair schedules reduce lateness and absence." },
    ar: { title: "انشر الجداول بدري وبعدل", body: "شارك جدول الأسبوع الجاي قبلها بكام يوم، ووزّع ورديات الويك إند والليل بالدور. الجداول الواضحة والعادلة بتقلل التأخير والغياب." },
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
