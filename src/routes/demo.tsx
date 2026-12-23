import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Odontogram } from "@/components/encounter/odontogram";
import { PublicPage } from "@/components/public-page";
import { useI18n } from "@/lib/i18n";
import { meta } from "@/lib/clinical";

export const Route = createFileRoute("/demo")({
  component: Demo,
  head: () => meta("Interactive tour", "Try a scripted fictional dental case without an account."),
});

const questions = [
  {
    id: "pain",
    en: "Complaint and release pain",
    ar: "الشكوى وألم رفع العضّة",
    answer: "My upper left tooth hurts when I bite on something firm, especially when I let go.",
    answerAr: "يوجعني ضرس في الأعلى من الجهة اليسرى عندما أعض على شيء قاسٍ، خصوصًا عند رفع العضّة.",
  },
  {
    id: "thermal",
    en: "Cold and heat",
    ar: "البارد والحرارة",
    answer:
      "Cold gives me a quick sharp feeling that settles in a couple of seconds. Heat is not a problem.",
    answerAr: "البارد يسبب إحساسًا حادًا سريعًا يزول خلال ثانيتين تقريبًا. الحرارة لا تزعجني.",
  },
  {
    id: "onset",
    en: "Onset and night pain",
    ar: "بداية الألم وألم الليل",
    answer:
      "It started about three weeks ago. It does not wake me at night and I have no constant ache.",
    answerAr: "بدأ منذ نحو ثلاثة أسابيع. لا يوقظني ليلًا وليس لدي ألم مستمر.",
  },
  {
    id: "medical",
    en: "Medical history, medicines and allergies",
    ar: "التاريخ الطبي والأدوية والحساسيات",
    answer: "I am generally well, take no regular medicines, and know of no medicine allergies.",
    answerAr: "صحتي جيدة عمومًا، ولا أتناول أدوية بانتظام ولا أعرف عن أي حساسية دوائية.",
  },
  {
    id: "dental",
    en: "Previous filling and clenching",
    ar: "حشوة سابقة والضغط على الأسنان",
    answer:
      "That tooth has a large old MOD amalgam filling. I sometimes clench my teeth when stressed.",
    answerAr: "في ذلك السن حشوة فضية كبيرة وقديمة. أضغط على أسناني أحيانًا عندما أكون متوترة.",
  },
];
const tests = ["bite", "cold", "probing", "radiograph"] as const;
const results: Record<string, { en: string; ar: string }> = {
  bite: {
    en: "Tooth Slooth: pain on release from the palatal cusp of 25; 24 and 26 are negative controls.",
    ar: "اختبار Tooth Slooth: ألم عند رفع العضّة عن الحدبة الحنكية للسن 25؛ والسنّان 24 و26 طبيعيان.",
  },
  cold: {
    en: "Tooth 25: brief response, about 2?3 seconds. Adjacent teeth respond normally.",
    ar: "السن 25: استجابة قصيرة نحو 2?3 ثوانٍ. استجابة الأسنان المجاورة طبيعية.",
  },
  probing: {
    en: "Tooth 25: circumferential probing depths 2?3 mm, with no isolated deep pocket.",
    ar: "السن 25: أعماق السبر حول السن 2?3 مم دون جيب عميق موضّع.",
  },
  radiograph: {
    en: "No diagnostic image is supplied. A hairline crack often does not appear on a 2D radiograph; this written description is not an X-ray.",
    ar: "لا تُقدَّم صورة تشخيصية. قد لا يظهر الشرخ الدقيق في صورة ثنائية الأبعاد؛ وهذا الوصف المكتوب ليس صورة أشعة.",
  },
};
const choices = [
  "Incomplete crown fracture / Cracked tooth syndrome",
  "Symptomatic irreversible pulpitis",
  "Acute apical abscess",
  "Vertical root fracture",
];

export function Demo() {
  const { tr, lang } = useI18n();
  const [step, setStep] = useState(1);
  const [covered, setCovered] = useState<string[]>([]);
  const [tooth, setTooth] = useState<string | null>(null);
  const [examResults, setExamResults] = useState<Record<string, string[]>>({});
  const [diagnosis, setDiagnosis] = useState("");
  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [seconds, setSeconds] = useState(60);
  useEffect(() => {
    if (step !== 1) return;
    const timer = window.setInterval(() => setSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [step]);
  const restart = () => {
    setStep(1);
    setCovered([]);
    setTooth(null);
    setExamResults({});
    setDiagnosis("");
    setReason("");
    setSubmitted(false);
    setSeconds(60);
  };
  const runTest = (id: string, test: string) =>
    setExamResults((old) => ({ ...old, [id]: [...new Set([...(old[id] ?? []), test])] }));
  const resultText = (id: string, test: string) => {
    if (id === "25") return lang === "ar" ? results[test]?.ar : results[test]?.en;
    if (id === "24" || id === "26")
      return lang === "ar"
        ? "استجابة طبيعية دون ألم مستثار."
        : "Normal response with no provoked pain.";
    return lang === "ar"
      ? "لا توجد نتيجة مكتوبة لهذا السن في هذا العرض."
      : "No scripted finding is available for this tooth in this preview.";
  };
  const correct = diagnosis === choices[0];
  return (
    <PublicPage
      title={tr("Sara, 34 / tooth 25", "سارة، 34 عامًا / السن 25")}
      description={tr(
        "Fictional educational case ? scripted preview, no account, no AI call, and no saved grade.",
        "حالة تعليمية خيالية ? عرض تجريبي مكتوب، بلا حساب أو استدعاء للذكاء الاصطناعي أو حفظ لدرجة.",
      )}
    >
      <div className="mb-5 flex flex-wrap gap-2">
        {[
          tr("1 · Quick interview", "1 · مقابلة سريعة"),
          tr("2 · Interactive exam", "2 · فحص تفاعلي"),
          tr("3 · Diagnosis", "3 · التشخيص"),
        ].map((label, i) => (
          <span key={label} className={`status-badge ${step === i + 1 ? "approved" : "neutral"}`}>
            {label}
          </span>
        ))}
      </div>
      {step === 1 && (
        <section className="card">
          <h2 className="card-title">{tr("Quick interview", "مقابلة سريعة")}</h2>
          <span className="status-badge neutral mt-2 inline-flex" aria-live="polite">
            {tr(`${seconds}s remaining`, `متبقي ${seconds} ثانية`)}
          </span>
          <p className="muted mt-2 text-sm">
            {tr(
              `${covered.length} / 5 key history areas asked`,
              `تم السؤال عن ${covered.length} / 5 من جوانب التاريخ المهمة`,
            )}
          </p>
          <div className="my-4 h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary" style={{ width: `${covered.length * 20}%` }} />
          </div>
          <div className="grid gap-3">
            {questions.map((q) => (
              <div key={q.id} className="rounded-lg border border-border p-3">
                <button
                  className="outlined-button !whitespace-normal text-start"
                  disabled={covered.includes(q.id)}
                  onClick={() => setCovered((old) => [...old, q.id])}
                >
                  {tr(q.en, q.ar)}
                </button>
                {covered.includes(q.id) && (
                  <p className="message mt-3" dir="auto">
                    {lang === "ar" ? q.answerAr : q.answer}
                  </p>
                )}
              </div>
            ))}
          </div>
          <button
            className="primary-button mt-5"
            disabled={covered.length < 1}
            onClick={() => setStep(2)}
          >
            {tr("Continue to exam", "متابعة إلى الفحص")}
          </button>
        </section>
      )}
      {step === 2 && (
        <div className="grid gap-4">
          <p className="info-banner">
            {tr(
              "Select tooth 25, then request each examination. Teeth 24 and 26 provide normal controls.",
              "اختر السن 25 ثم اطلب الفحوص. السنّان 24 و26 للمقارنة الطبيعية.",
            )}
          </p>
          <Odontogram
            mode="demo"
            selectedTooth={tooth}
            onSelectTooth={setTooth}
            highlightTeeth={["25"]}
            findings={examResults}
            onRunTest={runTest}
          />
          {tooth && (
            <div className="card">
              <h3 className="card-title">
                {tr("Available scripted findings", "النتائج المكتوبة المتاحة")}
              </h3>
              <div className="mt-3 grid gap-2">
                {tests.map((test) => (
                  <div key={test} className="rounded-lg border border-border p-3">
                    <span className="status-badge neutral">{test}</span>
                    {examResults[tooth]?.includes(test) ? (
                      <p className="mt-2 text-sm" dir="auto">
                        {resultText(tooth, test)}
                      </p>
                    ) : (
                      <button className="outlined-button mt-2" onClick={() => runTest(tooth, test)}>
                        {tr(`Request ${test}`, `طلب فحص ${test}`)}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
          <button className="primary-button" disabled={!tooth} onClick={() => setStep(3)}>
            {tr("Continue to diagnosis", "متابعة إلى التشخيص")}
          </button>
        </div>
      )}
      {step === 3 && (
        <section className="card">
          {!submitted ? (
            <>
              <h2 className="card-title">
                {tr("Choose the most likely diagnosis", "اختر التشخيص الأرجح")}
              </h2>
              <fieldset className="mt-4 grid gap-3">
                {choices.map((choice) => (
                  <label
                    key={choice}
                    className="flex items-center gap-3 rounded-lg border border-border p-3"
                  >
                    <input
                      type="radio"
                      name="diagnosis"
                      value={choice}
                      checked={diagnosis === choice}
                      onChange={() => setDiagnosis(choice)}
                    />
                    <span>
                      {tr(
                        choice,
                        choice === choices[0]
                          ? "كسر تاج غير مكتمل / متلازمة السن المتشقق"
                          : choice === choices[1]
                            ? "التهاب لب غير قابل للعكس مصحوب بأعراض"
                            : choice === choices[2]
                              ? "خراج ذروي حاد"
                              : "كسر جذري عمودي",
                      )}
                    </span>
                  </label>
                ))}
              </fieldset>
              <label className="field mt-4 block">
                <span>{tr("Brief reasoning (optional)", "تعليل موجز (اختياري)")}</span>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
              </label>
              <button
                className="primary-button mt-4"
                disabled={!diagnosis}
                onClick={() => setSubmitted(true)}
              >
                {tr("See scripted debrief", "عرض المراجعة المكتوبة")}
              </button>
            </>
          ) : (
            <>
              <h2 className="card-title">
                {correct
                  ? tr("Strong fit: cracked tooth syndrome", "اختيار مناسب: متلازمة السن المتشقق")
                  : tr("Review the pattern", "راجع نمط الحالة")}
              </h2>
              <p className="mt-3">
                {tr(
                  "The best match is an incomplete crown fracture / cracked tooth syndrome. The reported pain on release, brief cold response, large MOD amalgam and clenching support this pattern.",
                  "الاحتمال الأرجح كسر تاج غير مكتمل / متلازمة السن المتشقق. يدعم ذلك ألم رفع العضّة والاستجابة القصيرة للبرد والحشوة الكبيرة والضغط على الأسنان.",
                )}
              </p>
              <h3 className="mt-4 font-semibold">{tr("History areas", "جوانب التاريخ")}</h3>
              <p className="muted text-sm">
                {tr(`${covered.length} / 5 explored`, `تم استكشاف ${covered.length} / 5`)}
              </p>
              <ul className="mt-2 grid gap-1 text-sm">
                {questions.map((q) => (
                  <li key={q.id}>
                    {covered.includes(q.id) ? "✓" : "○"} {tr(q.en, q.ar)}
                  </li>
                ))}
              </ul>
              <h3 className="mt-4 font-semibold">{tr("Examinations", "الفحوص")}</h3>
              <ul className="mt-2 grid gap-1 text-sm">
                {tests.map((test) => (
                  <li key={test}>
                    {examResults["25"]?.includes(test) ? "✓" : "○"}{" "}
                    {tr(
                      test,
                      test === "cold"
                        ? "اختبار البرودة"
                        : test === "bite"
                          ? "اختبار العض"
                          : test === "probing"
                            ? "السبر"
                            : "الصورة الشعاعية",
                    )}
                  </li>
                ))}
              </ul>
              <p className="muted mt-3 text-sm">
                {tr(
                  "A normal appearing 2D radiograph does not exclude a hairline crack. Consider conservative stabilization, cuspal coverage when indicated, and referral or endodontic assessment if pulpal symptoms evolve. This is an educational script, not patient-specific advice.",
                  "الصورة الثنائية الأبعاد التي تبدو طبيعية لا تستبعد شرخًا دقيقًا. يُنظر في التثبيت المحافظ والتغطية الحدبية عند الحاجة وتقييم اختصاصي إذا تطورت أعراض اللب. هذا نص تعليمي وليس نصيحة لمريض بعينه.",
                )}
              </p>
              <ol className="mt-4 grid gap-2 text-xs">
                <li>
                  American Association of Endodontists (2008).{" "}
                  <i>Endodontics: Colleagues for Excellence ? Cracking the Cracked Tooth Code.</i>
                </li>
                <li>
                  Banerji S, Mehta B, Millar JB (2010).{" "}
                  <i>
                    Cracked tooth syndrome. Part 2: restorative options for the management of
                    cracked tooth syndrome.
                  </i>{" "}
                  Br Dent J 208:503?514.
                </li>
              </ol>
              <div className="mt-5 flex flex-wrap gap-3">
                <button className="outlined-button" onClick={restart}>
                  {tr("Restart demo", "إعادة العرض")}
                </button>
                <Link to="/login" className="primary-button">
                  {tr("Sign in for full AI cases", "سجّل الدخول للحالات الكاملة بالذكاء الاصطناعي")}
                </Link>
              </div>
            </>
          )}
        </section>
      )}
    </PublicPage>
  );
}
