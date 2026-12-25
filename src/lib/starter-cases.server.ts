import type { CasePayload } from "./clinical";

/**
 * Private, doctor-only teaching drafts for the competition demonstration.
 * This module is server-only so student bundles never contain hidden diagnoses,
 * rubric keys, or scripted findings. References intentionally start unverified.
 */
const fact = (
  id: string,
  category: CasePayload["facts"][number]["category"],
  topic: string,
  answer: string,
  answer_ar: string,
  critical = false,
  visibility: "natural" | "asked" = "asked",
): CasePayload["facts"][number] => ({
  id,
  category,
  topic,
  answer,
  answer_ar,
  critical,
  visibility,
});

const rubric = (items: Record<string, string[]>) =>
  [
    ["history", "History Taking", 20],
    ["examination", "Examination Selection", 15],
    ["reasoning", "Clinical Reasoning", 20],
    ["diagnosis", "Diagnosis", 20],
    ["radiograph", "Radiographic Interpretation", 10],
    ["treatment", "Treatment Planning and Safety", 10],
    ["communication", "Communication", 5],
  ].map(([key, category, weight]) => ({
    key: key as CasePayload["rubric"][number]["key"],
    category: category as string,
    weight: weight as number,
    criteria:
      "Award points only for evidence in the student's own interview, examination requests, or submitted reasoning. Faculty must calibrate before use.",
    items: (items[key as string] ?? []).map((text, i) => ({ id: `${key}-${i + 1}`, text })),
  }));

const reference = (text: string) => ({ text, verified: false });

export const STARTER_CASES: { code: string; payload: CasePayload }[] = [
  {
    code: "DB-ENDO-001",
    payload: {
      title: "The Lingering Toothache",
      title_ar: "ألم السن الذي يستمر بعد المثير",
      specialty: "Endodontics",
      difficulty: "Intermediate",
      topic: "DB-ENDO-001 · Pulpal and apical diagnosis",
      case_type: "Simulated / Educational",
      summary:
        "A 27-year-old accountant reports lingering thermal pain in a lower-right molar. Students must distinguish pulpal diagnosis from apical diagnosis and use control teeth.",
      summary_ar:
        "محاسب عمره 27 عامًا يشكو ألمًا حراريًا مستمرًا في رحى سفلية يمنى. على الطالب التفريق بين تشخيص اللب والأنسجة حول الذروية واستخدام أسنان ضابطة.",
      estimated_minutes: 20,
      objectives: [
        "Take a focused pain history",
        "Select and compare sensibility tests with control teeth",
        "State separate pulpal and apical diagnoses",
        "Discuss restorability and supervised treatment planning",
      ],
      identity: {
        name: "Omar Khalil",
        name_ar: "عمر خليل",
        age: 27,
        sex: "male",
        occupation: "Accountant",
        chiefComplaint: "Pain in a lower-right back tooth.",
        chiefComplaint_ar: "ألم في ضرس خلفي في الجهة السفلية اليمنى.",
        portrait: "/cases/db-endo-001-patient.svg",
      },
      personality_type: "anxious",
      personality:
        "Omar is polite, mildly worried because pain sometimes wakes him, and speaks in short conversational answers. In Jordanian Arabic, use a natural Amman/Jordanian dialect. Answer personal small-talk questions with harmless consistent fictional details, but never invent or alter clinical facts. Do not volunteer test findings, diagnosis, differentials, or rubric. If a clinical fact is not specified, say you are unsure rather than guessing.",
      voice: "Kore",
      facts: [
        fact(
          "complaint",
          "chief_complaint",
          "Chief complaint and location",
          "Pain in the lower-right posterior region, around the first molar.",
          "الألم في الجهة الخلفية السفلية اليمنى، تقريبًا عند الرحى الأولى.",
          true,
        ),
        fact(
          "onset",
          "hpi",
          "Onset and course",
          "The pain began several days ago and is intermittent, with occasional spontaneous episodes.",
          "بدأ الألم قبل عدة أيام، يأتي على فترات، وأحيانًا يحدث من دون مثير.",
          true,
        ),
        fact(
          "thermal",
          "pain",
          "Thermal triggers and duration",
          "Cold and hot drinks trigger pain; it lingers for approximately 30–60 seconds after the stimulus is removed.",
          "المشروبات الباردة والساخنة تثير الألم، ويستمر نحو 30–60 ثانية بعد زوال المثير.",
          true,
        ),
        fact(
          "night",
          "pain",
          "Sleep and referral",
          "It sometimes wakes him at night and occasionally refers toward the ear.",
          "يوقظه أحيانًا ليلًا، وقد يمتد أحيانًا باتجاه الأذن.",
          true,
        ),
        fact(
          "medical",
          "medical",
          "Medical history",
          "No chronic medical conditions reported.",
          "لا يذكر وجود أمراض مزمنة.",
          true,
        ),
        fact(
          "medications",
          "medications",
          "Regular medicines",
          "No regular medicines.",
          "لا يتناول أدوية بانتظام.",
        ),
        fact(
          "allergies",
          "allergies",
          "Drug allergies",
          "No known drug allergies.",
          "لا توجد حساسية دوائية معروفة.",
          true,
        ),
        fact(
          "dental",
          "dental",
          "Dental history",
          "He has not had this tooth treated before and is unsure when the cavity first appeared.",
          "لم يُعالج هذا السن سابقًا، ولا يعرف متى ظهر التسوس أول مرة.",
        ),
        fact(
          "social",
          "risk_factors",
          "Occupation and daily life",
          "He works as an accountant and is concerned about missing work.",
          "يعمل محاسبًا ويقلق من التغيب عن العمل.",
        ),
      ],
      examinations: [
        {
          id: "visual",
          name: "Visual inspection",
          name_ar: "المعاينة البصرية",
          result: "Deep caries is visible in the mandibular right first molar.",
          result_ar: "يظهر تسوس عميق في الرحى الأولى السفلية اليمنى.",
          instructions: "Dry and inspect the tooth; compare with adjacent teeth.",
          interpretation:
            "Deep caries approaches the pulp; assess pulp and apical status separately.",
          image_path: "/cases/db-endo-001.svg",
          recommended: true,
        },
        {
          id: "cold",
          name: "Cold test",
          name_ar: "اختبار البرودة",
          result:
            "Exaggerated response on the affected tooth lasting about 45 seconds. A control tooth responds and settles immediately.",
          result_ar:
            "استجابة شديدة في السن المصاب تستمر قرابة 45 ثانية. تستجيب السن الضابطة ثم تهدأ فورًا.",
          instructions: "Test an appropriate control tooth and record response and duration.",
          interpretation:
            "A lingering response supports significant pulpal inflammation but is interpreted with the history and other tests.",
          image_path: "",
          recommended: true,
        },
        {
          id: "percussion",
          name: "Percussion",
          name_ar: "اختبار القرع",
          result: "Negative; no tenderness compared with control teeth.",
          result_ar: "سلبي؛ لا توجد حساسية مقارنة بالأسنان الضابطة.",
          instructions: "Compare axial and lateral percussion with controls.",
          interpretation: "No elicited percussion tenderness in this scenario.",
          image_path: "",
          recommended: true,
        },
        {
          id: "palpation",
          name: "Apical palpation",
          name_ar: "الجس حول الذروة",
          result: "Negative.",
          result_ar: "سلبي.",
          instructions: "Palpate the relevant mucobuccal fold.",
          interpretation: "No tenderness on palpation.",
          image_path: "",
          recommended: true,
        },
        {
          id: "ept",
          name: "Electric pulp test",
          name_ar: "اختبار اللب الكهربائي",
          result: "Positive response.",
          result_ar: "استجابة إيجابية.",
          instructions: "Compare with control teeth.",
          interpretation:
            "A positive response indicates sensory response, not pulp health by itself.",
          image_path: "",
          recommended: true,
        },
        {
          id: "probing",
          name: "Periodontal probing and mobility",
          name_ar: "سبر اللثة والحركة",
          result: "Probing is within normal limits; mobility grade 0.",
          result_ar: "السبر ضمن الحدود الطبيعية؛ الحركة درجة صفر.",
          instructions: "Probe around the tooth and assess mobility.",
          interpretation: "No isolated deep pocket or mobility is found.",
          image_path: "",
          recommended: true,
        },
        {
          id: "bite",
          name: "Bite test",
          name_ar: "اختبار العض",
          result: "Negative.",
          result_ar: "سلبي.",
          instructions: "Assess cusp-by-cusp and on release where appropriate.",
          interpretation: "No reproduced bite pain in this scenario.",
          image_path: "",
          recommended: false,
        },
        {
          id: "radiograph",
          name: "Periapical radiograph",
          name_ar: "صورة حول ذروية",
          result: "Deep caries approaches the pulp. No definite apical radiolucency is seen.",
          result_ar: "يقترب التسوس العميق من اللب. لا تُرى شفافية ذروية واضحة.",
          instructions: "Interpret with clinical tests; avoid overcalling subtle findings.",
          interpretation:
            "No definite apical radiolucency. The normal apical diagnosis is supported by negative percussion and palpation.",
          image_path: "",
          recommended: true,
        },
      ],
      diagnosis: "",
      pulpal_diagnosis: "Symptomatic irreversible pulpitis",
      apical_diagnosis: "Normal apical tissues",
      differentials: [
        "Reversible pulpitis: less likely because the thermal pain lingers and spontaneous/night pain is reported.",
        "Symptomatic apical periodontitis: less likely because percussion and palpation are negative.",
        "Cracked tooth: consider if symptoms or examination later support it; bite test is negative here.",
        "Dentin hypersensitivity: less likely given deep caries and lingering/spontaneous pain.",
      ],
      reasoning:
        "Use the symptom pattern and comparative testing together. A positive EPT only indicates a neural response and does not establish pulp health. State the pulpal diagnosis separately from the apical diagnosis; do not infer apical disease from deep caries alone.",
      interpretation:
        "The findings support a pulpal diagnosis of symptomatic irreversible pulpitis and normal apical tissues in this teaching scenario. Clinical diagnosis is not histology; treatment choices depend on a complete assessment, restorability, patient factors, current evidence, and supervision.",
      radiographic_interpretation:
        "Deep caries approaches the pulp. No definite apical radiolucency. A radiograph alone does not diagnose pulp status.",
      expected_findings:
        "Lingering cold response around 45 seconds, control response resolves immediately, EPT positive, percussion and palpation negative, normal probing, mobility 0, and no definite apical radiolucency.",
      critical_findings: [
        "Lingering thermal response and spontaneous/night pain",
        "Separate pulpal diagnosis from apical diagnosis",
        "No percussion/palpation tenderness and no definite apical radiolucency",
      ],
      negative_findings: [
        "No reported chronic disease or regular medicines",
        "No known drug allergies",
        "No swelling or mobility reported in the scripted findings",
      ],
      common_mistakes: [
        "Calling EPT proof of a healthy pulp",
        "Diagnosing apical periodontitis despite the scripted negative apical tests",
        "Using a radiograph alone to determine pulp vitality",
        "Failing to assess restorability and patient preferences",
      ],
      references: [
        reference(
          "AAE, Recommended Diagnostic Terminology (2009), https://www.aae.org/specialty/wp-content/uploads/sites/2/2017/07/aaeconsensusconferencerecommendeddiagnosticterminology.pdf — terminology for pulpal and apical diagnoses.",
        ),
        reference(
          "AAE/ESE, Updating Diagnostic Terminology in Endodontics, https://www.aae.org/specialty/diagnostic-terminology-stakeholder-input/ — current terminology initiative; faculty should check the latest adopted terminology.",
        ),
      ],
      treatment_plan:
        "Educational discussion only: assess restorability and explain options after diagnosis; consider appropriate vital pulp/endodontic or restorative pathways under qualified supervision and current local guidance. Do not prescribe or promise a specific procedure from this case alone.",
      follow_up:
        "Explain the need for timely definitive dental assessment and review after treatment; provide clear instructions to seek urgent help if swelling, fever, or worsening symptoms develop.",
      patient_education:
        "Explain the separate meanings of pulp and apical diagnoses in plain language, discuss uncertainty and options, and invite questions.",
      rubric: rubric({
        reasoning: [
          "Integrates lingering thermal and spontaneous/night symptoms",
          "Uses control tooth comparison and interprets EPT cautiously",
        ],
        diagnosis: [
          "Identifies symptomatic irreversible pulpitis",
          "Identifies normal apical tissues separately",
        ],
        radiograph: [
          "Describes deep caries approaching pulp",
          "Does not claim a definite apical lesion",
        ],
        treatment: [
          "Mentions restorability and supervised options",
          "Avoids unsupported treatment certainty",
        ],
        communication: ["Uses clear, empathetic language and checks understanding"],
      }),
    },
  },
  {
    code: "DB-CAR-002",
    payload: {
      title: "The Silent Cavity",
      title_ar: "التجويف الصامت",
      specialty: "Restorative Dentistry",
      difficulty: "Beginner",
      topic: "DB-CAR-002 · Caries activity and minimally invasive management",
      case_type: "Simulated / Educational",
      summary:
        "A student with a dark occlusal mark has no significant pain. The intact surface and risk context should guide assessment rather than color alone.",
      summary_ar:
        "طالبة لديها علامة داكنة على سطح طاحن دون ألم مهم. يجب أن يوجّه تقييم السطح وعوامل الخطورة القرار بدل اللون وحده.",
      estimated_minutes: 18,
      objectives: [
        "Distinguish lesion appearance from lesion activity",
        "Assess caries risk using history and examination",
        "Avoid unnecessary operative treatment",
        "Discuss prevention and monitoring",
      ],
      identity: {
        name: "Lina Haddad",
        name_ar: "لينا حداد",
        age: 22,
        sex: "female",
        occupation: "University student",
        chiefComplaint: "A dark mark on a back tooth, without significant pain.",
        chiefComplaint_ar: "علامة داكنة على ضرس خلفي دون ألم ملحوظ.",
        portrait: "/cases/db-car-002-patient.svg",
      },
      personality_type: "calm",
      personality:
        "Lina is calm and curious, and is worried the dark mark means she needs a filling. Use natural Jordanian Arabic if addressed in Arabic. Small-talk details can be improvised consistently; clinical details must stay within the case facts. Do not reveal the diagnosis or assessment rubric.",
      voice: "Kore",
      facts: [
        fact(
          "complaint",
          "chief_complaint",
          "Chief complaint",
          "She noticed a dark mark in a posterior tooth and has no significant pain.",
          "لاحظت علامة داكنة على سن خلفي ولا تعاني ألمًا ملحوظًا.",
          true,
        ),
        fact(
          "symptoms",
          "pain",
          "Symptoms",
          "No spontaneous pain, lingering thermal pain, or swelling.",
          "لا يوجد ألم تلقائي أو ألم حراري مستمر أو تورم.",
          true,
        ),
        fact(
          "diet",
          "risk_factors",
          "Diet",
          "She frequently snacks on sugary foods between meals.",
          "تتناول وجبات خفيفة محلاة بين الوجبات بشكل متكرر.",
          true,
        ),
        fact(
          "brushing",
          "risk_factors",
          "Oral hygiene",
          "She brushes once daily and does not consistently clean between teeth.",
          "تنظف أسنانها مرة يوميًا ولا تنظف بين الأسنان بانتظام.",
        ),
        fact(
          "medical",
          "medical",
          "Medical history",
          "No chronic conditions reported.",
          "لا تذكر أمراضًا مزمنة.",
          true,
        ),
        fact(
          "meds",
          "medications",
          "Medicines",
          "No regular medicines.",
          "لا تتناول أدوية بانتظام.",
        ),
        fact(
          "allergy",
          "allergies",
          "Allergies",
          "No known allergies.",
          "لا توجد حساسيات معروفة.",
          true,
        ),
        fact(
          "drymouth",
          "medical",
          "Dry mouth",
          "She does not report dry mouth.",
          "لا تذكر جفاف الفم.",
        ),
        fact(
          "history",
          "dental",
          "Dental history",
          "She has had one previous dental filling.",
          "سبق أن حصلت على حشوة سنية واحدة.",
        ),
      ],
      examinations: [
        {
          id: "visual",
          name: "Clean, dry visual examination",
          name_ar: "فحص بصري بعد التنظيف والتجفيف",
          result:
            "A chalky opaque white lesion is present in an occlusal fissure. The surface is intact without cavitation.",
          result_ar: "توجد آفة بيضاء طباشيرية معتمة في أخدود طاحن. السطح سليم دون تجويف.",
          instructions: "Clean and dry the surface; inspect without forceful probing.",
          interpretation:
            "Appearance alone does not prove activity; consider surface texture, plaque stagnation, and patient-level risk.",
          image_path: "/cases/db-car-002.svg",
          recommended: true,
        },
        {
          id: "probing",
          name: "Gentle surface assessment",
          name_ar: "تقييم لطيف للسطح",
          result: "Surface remains intact; no cavitation is detected.",
          result_ar: "يبقى السطح سليمًا ولا يظهر تجويف.",
          instructions: "Avoid forceful use of a sharp explorer.",
          interpretation: "No cavitation is established in this scenario.",
          image_path: "",
          recommended: true,
        },
        {
          id: "radiograph",
          name: "Bitewing radiograph",
          name_ar: "صورة بايت وينغ",
          result: "No definite dentinal radiolucency.",
          result_ar: "لا تظهر شفافية واضحة في العاج.",
          instructions: "Assess image quality and interpret with clinical findings.",
          interpretation:
            "No definite dentinal radiolucency; this does not by itself determine lesion activity.",
          image_path: "",
          recommended: true,
        },
      ],
      diagnosis:
        "Active noncavitated enamel caries lesion in an elevated caries-risk context; activity is an educational working interpretation, not established by whiteness alone.",
      pulpal_diagnosis: "",
      apical_diagnosis: "",
      differentials: [
        "Inactive caries lesion",
        "Developmental enamel defect",
        "Enamel hypomineralization",
        "Fluorosis (distribution and history would help distinguish)",
      ],
      reasoning:
        "Assess lesion surface and plaque stagnation together with caries-risk factors. A white spot alone does not prove activity. The scripted surface is intact and the bitewing has no definite dentinal radiolucency, so do not assume cavitation or jump to operative treatment.",
      interpretation:
        "The educational case is consistent with an intact, noncavitated enamel lesion in a patient with modifiable risk factors. Confirm activity using a structured clinical assessment and local protocol.",
      radiographic_interpretation:
        "Bitewing shows no definite dentinal radiolucency. It cannot establish lesion activity on its own.",
      expected_findings:
        "Chalky opaque white occlusal fissure lesion, intact surface, moderate plaque, frequent sugary snacks, once-daily brushing, no reported dry mouth, and no definite dentinal radiolucency.",
      critical_findings: [
        "Surface is intact without cavitation",
        "Frequent sugar exposures and plaque are relevant risk context",
        "No definite dentinal radiolucency",
      ],
      negative_findings: [
        "No significant pain",
        "No reported dry mouth",
        "No chronic conditions or regular medication reported",
      ],
      common_mistakes: [
        "Assuming every dark or white mark is active cavitated caries",
        "Treating the radiograph as a direct activity test",
        "Recommending drilling without assessing cavitation and risk",
        "Giving generic advice without discussing the patient's routine",
      ],
      references: [
        reference(
          "ADA, Caries Risk Assessment and Management, https://www.ada.org/resources/ada-library/oral-health-topics/caries-risk-assessment-and-management — risk context and prevention.",
        ),
        reference(
          "ADA, Nonrestorative Treatments for Carious Lesions (2018 guideline resources), https://www.ada.org/resources/research/science-and-research-institute/evidence-based-dental-research/caries-management-clinical-practice-guidelines/evidence-based-clinical-practice-guideline-on-nonrestorative-treatments-for-caries-lesions — lesion-specific nonrestorative options; verify current local recommendations.",
        ),
      ],
      treatment_plan:
        "Educational plan: explain risk and uncertainty, agree on fluoride exposure and oral hygiene support, reduce frequency of free-sugar exposures, consider a lesion-appropriate nonoperative strategy and monitoring under local guidance. Do not restore solely because the lesion is white or dark.",
      follow_up:
        "Set a risk-appropriate review and document lesion appearance/activity so change can be compared over time.",
      patient_education:
        "Use a shared plan: brush twice daily with fluoride toothpaste, clean interdentally as appropriate, and reduce the frequency of sugary snacks.",
      rubric: rubric({
        reasoning: [
          "Separates lesion appearance from activity",
          "Uses patient-level risk factors in interpretation",
        ],
        diagnosis: [
          "Recognizes an intact noncavitated enamel lesion",
          "States uncertainty about activity rather than overclaiming",
        ],
        radiograph: [
          "Reports no definite dentinal radiolucency",
          "Does not infer activity from the image alone",
        ],
        treatment: [
          "Prioritizes prevention/monitoring and avoids unnecessary operative treatment",
          "Discusses a personalized diet and fluoride plan",
        ],
        communication: [
          "Explains uncertainty and options in understandable, nonjudgmental language",
        ],
      }),
    },
  },
  {
    code: "DB-PER-003",
    payload: {
      title: "Bleeding Gums, Deeper Problem",
      title_ar: "نزف اللثة ومشكلة أعمق",
      specialty: "Periodontology",
      difficulty: "Intermediate",
      topic: "DB-PER-003 · Periodontal charting, staging, and grading",
      case_type: "Simulated / Educational",
      summary:
        "A 41-year-old smoker reports bleeding gums and mobility. Students must use attachment loss, bone loss, extent, and risk modifiers rather than smoking alone.",
      summary_ar:
        "مدخن عمره 41 عامًا يشكو نزف اللثة وحركة الأسنان. يجب الاستناد إلى فقد الارتباط والعظم والامتداد وعوامل الخطورة، لا التدخين وحده.",
      estimated_minutes: 22,
      objectives: [
        "Collect a periodontal and social risk history",
        "Interpret probing depth, attachment loss, bleeding, and radiographs",
        "Construct and qualify a periodontal diagnosis",
        "Discuss risk-factor control and supportive care",
      ],
      identity: {
        name: "Sami Nasser",
        name_ar: "سامي ناصر",
        age: 41,
        sex: "male",
        occupation: "Warehouse supervisor",
        chiefComplaint: "Bleeding gums and a feeling that two lower front teeth move.",
        chiefComplaint_ar: "نزف في اللثة وشعور بحركة سنّين أماميين سفليين.",
        portrait: "/cases/db-per-003-patient.svg",
      },
      personality_type: "limited_knowledge",
      personality:
        "Sami is direct but cooperative and has limited dental terminology. He is embarrassed about smoking and responds better to nonjudgmental questions. Do not disclose exam results until requested. Maintain the given quantities and facts.",
      voice: "Kore",
      facts: [
        fact(
          "complaint",
          "chief_complaint",
          "Chief complaint",
          "His gums bleed when brushing and two lower front teeth feel mobile.",
          "تنزف لثته عند التنظيف ويشعر بحركة سنّين أماميين سفليين.",
          true,
        ),
        fact(
          "smoking",
          "risk_factors",
          "Smoking",
          "He smokes about 8 cigarettes each day and has done so for 15 years.",
          "يدخن نحو 8 سجائر يوميًا منذ 15 سنة.",
          true,
        ),
        fact(
          "hygiene",
          "risk_factors",
          "Oral hygiene",
          "He brushes once daily.",
          "ينظف أسنانه مرة واحدة يوميًا.",
        ),
        fact(
          "attendance",
          "dental",
          "Dental attendance",
          "Dental visits have been irregular.",
          "مراجعته لطبيب الأسنان غير منتظمة.",
        ),
        fact(
          "family",
          "risk_factors",
          "Family history",
          "Several family members lost teeth as adults; details are not known.",
          "فقد بعض أفراد أسرته أسنانًا في سن البلوغ، ولا يعرف التفاصيل.",
        ),
        fact(
          "medical",
          "medical",
          "Medical history",
          "He reports no known diabetes or cardiovascular disease.",
          "لا يذكر إصابته بالسكري أو أمراض القلب والأوعية الدموية.",
          true,
        ),
        fact(
          "medications",
          "medications",
          "Medication",
          "No regular medicines.",
          "لا يتناول أدوية بانتظام.",
        ),
        fact(
          "allergy",
          "allergies",
          "Allergies",
          "No known allergies.",
          "لا توجد حساسيات معروفة.",
          true,
        ),
      ],
      examinations: [
        {
          id: "visual",
          name: "Gingival and plaque assessment",
          name_ar: "تقييم اللثة واللويحة",
          result: "Generalized gingival erythema and edema. Plaque score is 38%.",
          result_ar: "احمرار ووذمة لثوية معممان. مؤشر اللويحة 38٪.",
          instructions: "Assess the whole dentition, not only the symptomatic lower incisors.",
          interpretation:
            "Plaque-associated inflammation is present; complete periodontal charting is needed.",
          image_path: "/cases/db-per-003.svg",
          recommended: true,
        },
        {
          id: "probing",
          name: "Full periodontal charting",
          name_ar: "مخطط لثوي كامل",
          result:
            "Bleeding on probing is 42%. Multiple sites measure 4–5 mm. Interdental clinical attachment loss of 3–4 mm is present at two or more nonadjacent teeth; maximum CAL is 4 mm.",
          result_ar:
            "النزف عند السبر 42٪. توجد مواقع متعددة بعمق 4–5 مم. يوجد فقد ارتباط سريري بين سني 3–4 مم عند سنين غير متجاورين أو أكثر؛ أقصى فقد 4 مم.",
          instructions: "Record six sites per tooth and determine extent and worst site.",
          interpretation:
            "Findings support periodontitis when the required case definition is met; assess extent, stage, grade, and current status.",
          image_path: "",
          recommended: true,
        },
        {
          id: "mobility",
          name: "Mobility and furcation assessment",
          name_ar: "تقييم الحركة والتفرع",
          result:
            "Grade I mobility in two lower anterior teeth. No confirmed furcation involvement.",
          result_ar: "حركة درجة أولى في سنّين أماميين سفليين. لا يوجد إصابة تفرع مؤكدة.",
          instructions: "Record mobility and assess furcations where anatomically relevant.",
          interpretation: "Mobility is present but does not alone determine stage or prognosis.",
          image_path: "",
          recommended: true,
        },
        {
          id: "radiograph",
          name: "Periodontal radiographic review",
          name_ar: "مراجعة الصور حول السنية",
          result:
            "Horizontal bone loss is within the coronal third, approximately 15–33% at the worst site. No tooth has been lost due to periodontitis. No previous records are available.",
          result_ar:
            "فقد عظمي أفقي ضمن الثلث التاجي، يقارب 15–33٪ في أسوأ موقع. لم تُفقد أسنان بسبب التهاب دواعم السن. لا تتوفر سجلات سابقة.",
          instructions:
            "Use images showing the relevant root length and correlate with clinical attachment loss.",
          interpretation:
            "The scripted severity is compatible with Stage II. Grade B is provisional; explicitly discuss the smoking modifier and absence of longitudinal progression records.",
          image_path: "",
          recommended: true,
        },
      ],
      diagnosis:
        "Generalized periodontitis; provisional educational classification Stage II, Grade B; current smoking (about 8 cigarettes/day) is a risk modifier. Confirm extent and grading against complete records and the adopted local classification.",
      pulpal_diagnosis: "",
      apical_diagnosis: "",
      differentials: [
        "Plaque-induced gingivitis without periodontitis (does not explain qualifying interdental attachment and bone loss)",
        "Endodontic-periodontal lesion (no single-tooth pulpal evidence supplied)",
        "Traumatic occlusal forces (may contribute to mobility but do not explain generalized attachment loss)",
      ],
      reasoning:
        "Confirm the case definition using interdental CAL at at least two nonadjacent teeth. Stage using worst-site severity and complexity; grade from progression evidence or the bone-loss/age approach, then apply smoking as a modifier. Smoking alone is not the grading calculation. Assess present activity separately using probing depths and bleeding.",
      interpretation:
        "This teaching dataset supplies generalized signs, 3–4 mm interdental CAL at multiple nonadjacent teeth, coronal-third bone loss, no periodontitis-related tooth loss, and smoking below 10 cigarettes/day. Classification remains provisional pending complete charting and faculty review.",
      radiographic_interpretation:
        "Horizontal bone loss is limited to the coronal third, estimated 15–33% at the worst site. Correlate with full clinical charting; no periodontitis-related tooth loss is reported.",
      expected_findings:
        "Plaque 38%, BOP 42%, multiple 4–5 mm pockets, CAL 3–4 mm at nonadjacent teeth, max CAL 4 mm, grade I mobility in two lower incisors, no confirmed furcations, coronal-third horizontal bone loss, smoking about 8 cigarettes/day.",
      critical_findings: [
        "Qualifying interdental attachment loss at nonadjacent teeth",
        "Full periodontal chart and extent assessment",
        "Smoking is a risk modifier, not the sole basis for grading",
      ],
      negative_findings: [
        "No reported diabetes or cardiovascular disease",
        "No confirmed furcation involvement",
        "No periodontitis-related tooth loss reported",
      ],
      common_mistakes: [
        "Diagnosing from bleeding alone",
        "Staging from mobility without considering attachment/bone loss",
        "Assigning grade solely because the patient smokes",
        "Omitting the need for full-mouth assessment and supportive care",
      ],
      references: [
        reference(
          "SDCEP, Classification of periodontal diseases, https://www.periodontalcare.sdcep.org.uk/guidance/diagnosis/classification-of-periodontal-diseases/ — staging, grading, risk factors, and current status.",
        ),
        reference(
          "SDCEP, Establishing a periodontal diagnosis: periodontitis, https://periodontalcare.sdcep.org.uk/guidance/diagnosis/establishing-a-periodontal-diagnosis/periodontitis/ — case definition, stage, grade, and example diagnostic statement.",
        ),
      ],
      treatment_plan:
        "Educational plan: explain the diagnosis and risk, provide individualized oral hygiene and smoking-cessation support, and consider stepwise periodontal therapy with qualified clinicians. Set needs from the complete periodontal assessment, not stage/grade alone.",
      follow_up:
        "Reassess response after initial risk-factor and plaque-control care, then arrange supportive periodontal care based on status and risk.",
      patient_education:
        "Use nonjudgmental language about smoking and periodontal health; agree on one practical oral hygiene change and offer cessation support.",
      rubric: rubric({
        reasoning: [
          "Uses the nonadjacent-tooth CAL case definition",
          "Separates stage, grade, extent, and current status",
        ],
        diagnosis: [
          "States generalized periodontitis with provisional Stage II/Grade B",
          "Qualifies uncertainty and does not grade from smoking alone",
        ],
        radiograph: [
          "Describes coronal-third horizontal loss and correlates clinically",
          "Does not infer unreported tooth loss or furcation involvement",
        ],
        treatment: [
          "Plans risk-factor control and stepwise supervised periodontal care",
          "Includes smoking cessation support and maintenance",
        ],
        communication: ["Discusses smoking without blame and checks understanding"],
      }),
    },
  },
  {
    code: "DB-OM-004",
    payload: {
      title: "The Ulcer That Would Not Heal",
      title_ar: "قرحة لم تلتئم",
      specialty: "Oral Medicine",
      difficulty: "Advanced",
      topic: "DB-OM-004 · Oral lesion assessment and urgent referral",
      case_type: "Referral",
      summary:
        "A persistent lateral-tongue ulcer has concerning features. Students must describe and refer promptly without claiming a histologic diagnosis.",
      summary_ar:
        "قرحة مستمرة على جانب اللسان مع سمات مقلقة. على الطالب وصفها والإحالة دون الجزم بتشخيص نسيجي.",
      estimated_minutes: 20,
      objectives: [
        "Take a focused lesion and risk history",
        "Describe site, size, duration, margins, and palpation findings",
        "Recognize referral red flags",
        "Avoid delaying referral or labeling cancer without histology",
      ],
      identity: {
        name: "Khaled Mansour",
        name_ar: "خالد منصور",
        age: 56,
        sex: "male",
        occupation: "Taxi driver",
        chiefComplaint: "A painful sore on the right side of his tongue that has not healed.",
        chiefComplaint_ar: "قرحة مؤلمة على الجانب الأيمن من اللسان لم تلتئم.",
        portrait: "/cases/db-om-004-patient.svg",
      },
      personality_type: "anxious",
      personality:
        "Khaled is worried but tries to minimize the problem. Use empathetic, plain Jordanian Arabic if spoken to in Arabic. He can answer only the established history. Do not say he has cancer or provide hidden examination findings without a requested exam.",
      voice: "Kore",
      facts: [
        fact(
          "complaint",
          "chief_complaint",
          "Chief complaint",
          "A sore on the right side of his tongue has lasted five weeks.",
          "قرحة على الجانب الأيمن من اللسان مستمرة منذ خمسة أسابيع.",
          true,
        ),
        fact(
          "duration",
          "hpi",
          "Duration and change",
          "It has not healed and he thinks it is getting larger.",
          "لم تلتئم ويعتقد أنها تكبر.",
          true,
        ),
        fact("pain", "pain", "Pain", "Spicy food makes it hurt.", "تؤلمه الأطعمة الحارة.", true),
        fact(
          "smoking",
          "risk_factors",
          "Smoking",
          "He smokes about 10 cigarettes daily.",
          "يدخن نحو 10 سجائر يوميًا.",
          true,
        ),
        fact(
          "weight",
          "risk_factors",
          "Weight change",
          "He reports about 2 kg of unintentional weight loss.",
          "يذكر فقدان نحو كيلوغرامين من الوزن دون قصد.",
          true,
        ),
        fact(
          "swallow",
          "hpi",
          "Swallowing",
          "He reports no difficulty swallowing.",
          "لا يذكر صعوبة في البلع.",
        ),
        fact(
          "neck",
          "hpi",
          "Neck lump",
          "He is unsure whether he has noticed a neck lump.",
          "غير متأكد إن كان قد لاحظ كتلة في الرقبة.",
        ),
        fact(
          "medical",
          "medical",
          "Medical history",
          "No known immunosuppression.",
          "لا توجد حالة معروفة من نقص المناعة.",
          true,
        ),
        fact(
          "medication",
          "medications",
          "Relevant medicines",
          "No relevant regular medicine is reported.",
          "لا يذكر أدوية منتظمة ذات صلة.",
        ),
        fact(
          "allergies",
          "allergies",
          "Allergies",
          "Allergy status has not been confirmed.",
          "لم يتم تأكيد حالة الحساسية.",
          true,
        ),
      ],
      examinations: [
        {
          id: "extraoral",
          name: "Extraoral and cervical examination",
          name_ar: "الفحص خارج الفم والعقد الرقبية",
          result:
            "A small palpable right cervical node is present and requires specialist assessment.",
          result_ar: "توجد عقدة رقبية يمنى صغيرة مجسوسة وتحتاج إلى تقييم اختصاصي.",
          instructions:
            "Record location, size, mobility, tenderness, and associated findings; follow local referral pathway.",
          interpretation:
            "A node is not diagnostic of malignancy, but it adds concern in this context.",
          image_path: "",
          recommended: true,
        },
        {
          id: "intraoral",
          name: "Intraoral soft-tissue examination",
          name_ar: "فحص الأنسجة الرخوة داخل الفم",
          result:
            "Solitary ulcer on the right lateral tongue, approximately 13 × 8 mm, irregular margins, persistent ulcerated surface, and firmness at the margin. Tongue mobility is preserved.",
          result_ar:
            "قرحة منفردة على الجانب الأيمن من اللسان، نحو 13 × 8 مم، حواف غير منتظمة وسطح متقرح مستمر مع صلابة عند الحافة. حركة اللسان محفوظة.",
          instructions:
            "Describe and document dimensions, site, margins, surface, palpation, and cervical nodes.",
          interpretation:
            "Persistent unexplained ulcer with concerning features requires urgent specialist assessment; histology is needed for definitive diagnosis.",
          image_path: "/cases/db-om-004.svg",
          recommended: true,
        },
      ],
      diagnosis:
        "Persistent lateral-tongue ulcer with concerning features; urgent specialist assessment is required to exclude serious pathology. Do not diagnose squamous cell carcinoma without histopathology.",
      pulpal_diagnosis: "",
      apical_diagnosis: "",
      differentials: [
        "Traumatic ulcer",
        "Oral squamous cell carcinoma",
        "Chronic inflammatory ulcer",
        "Infectious ulcer",
      ],
      reasoning:
        "Document the lesion precisely, assess cervical nodes, ask about duration and change, and refer promptly through the local urgent pathway. A five-week unexplained ulcer, firmness, irregular margin, smoking, weight loss, and a node increase concern, but none alone confirms cancer.",
      interpretation:
        "This is a red-flag lesion requiring urgent specialist assessment and consideration of biopsy by the receiving specialist. Do not use an empirical trial as a reason to delay referral.",
      radiographic_interpretation:
        "No radiograph is required to establish the soft-tissue red flags in this case; imaging and biopsy decisions belong to the specialist pathway.",
      expected_findings:
        "Five-week right lateral tongue ulcer, approximately 13 × 8 mm, irregular margin, marginal firmness, possible growth, smoking, about 2 kg unintentional weight loss, and small right cervical node.",
      critical_findings: [
        "Persistent unexplained oral ulcer longer than three weeks",
        "Urgent referral rather than watchful waiting or delayed empirical treatment",
        "No definitive malignancy label without histopathology",
      ],
      negative_findings: [
        "No reported dysphagia",
        "Tongue mobility preserved",
        "No known immunosuppression reported",
      ],
      common_mistakes: [
        "Calling the lesion confirmed cancer without biopsy",
        "Reassuring solely because the lesion is small",
        "Failing to document duration, size, and site",
        "Delaying referral for an empirical treatment trial",
      ],
      references: [
        reference(
          "NICE NG12, Recommendations organised by site of cancer, https://www.nice.org.uk/guidance/ng12/chapter/Recommendations-organised-by-site-of-cancer — urgent referral considerations for unexplained oral ulceration lasting over three weeks and oral lumps/red patches.",
        ),
        reference(
          "SDCEP, Oral Health Assessment and Review guidance, https://www.sdcep.org.uk/published-guidance/oral-health-assessment/ — structured oral assessment; faculty should verify the current local pathway.",
        ),
      ],
      treatment_plan:
        "Educational plan: explain that the finding needs prompt specialist assessment and that referral does not mean cancer is confirmed. Arrange the local urgent referral pathway and communicate relevant history and examination findings.",
      follow_up:
        "Confirm referral handover and provide a clear contact route if symptoms worsen or the appointment is not arranged. Do not allow routine follow-up to replace urgent referral.",
      patient_education:
        "Use sensitive, non-alarming language: explain why prompt specialist assessment is needed and invite the patient to discuss concerns.",
      rubric: rubric({
        reasoning: [
          "Integrates duration, site, firmness, smoking, and node without overdiagnosis",
          "Distinguishes suspicion from histologic confirmation",
        ],
        diagnosis: [
          "Identifies a persistent ulcer requiring urgent specialist assessment",
          "Does not assert confirmed malignancy",
        ],
        radiograph: [
          "Recognizes that radiography does not rule out a mucosal lesion",
          "Does not order irrelevant imaging as a substitute for referral",
        ],
        treatment: [
          "Arranges urgent referral under local pathway",
          "Avoids delaying referral for empirical treatment",
        ],
        communication: ["Explains concern calmly and checks patient understanding"],
      }),
    },
  },
  {
    code: "DB-URG-005",
    payload: {
      title: "Swelling Beyond the Tooth",
      title_ar: "تورم تجاوز السن",
      specialty: "Dental Emergencies",
      difficulty: "Advanced",
      topic: "DB-URG-005 · Odontogenic infection and escalation",
      case_type: "Emergency",
      summary:
        "An adult has lower-molar pain, facial swelling, fever, and a localized fluctuant swelling. Students must check airway and spread, arrange urgent supervised care, and avoid treating antibiotics as source control.",
      summary_ar:
        "بالغة لديها ألم رحى سفلية وتورم وجهي وحمى وتورم موضعي متموج. يجب تقييم مجرى الهواء والانتشار وترتيب رعاية عاجلة بإشراف مختص وعدم اعتبار المضاد الحيوي بديلًا عن معالجة المصدر.",
      estimated_minutes: 22,
      objectives: [
        "Screen immediately for airway, swallowing, and systemic red flags",
        "Interpret dental and soft-tissue findings",
        "Plan urgent source control under supervision",
        "Use antibiotics according to systemic involvement and local guidance",
      ],
      identity: {
        name: "Maya Saleh",
        name_ar: "مايا صالح",
        age: 35,
        sex: "female",
        occupation: "Teacher",
        chiefComplaint: "Severe lower-left tooth pain with facial swelling since yesterday.",
        chiefComplaint_ar: "ألم شديد في سن سفلي أيسر مع تورم في الوجه منذ أمس.",
        portrait: "/cases/db-urg-005-patient.svg",
      },
      personality_type: "anxious",
      personality:
        "Maya is tired and anxious but can answer clearly. Use calm, direct Jordanian Arabic when appropriate. If asked about breathing or swallowing, answer exactly from the facts. Do not improvise reassuring negatives beyond those explicitly stated. Do not reveal examination findings unless asked for the relevant examination.",
      voice: "Kore",
      facts: [
        fact(
          "complaint",
          "chief_complaint",
          "Chief complaint",
          "Severe lower-left dental pain for four days; facial swelling began yesterday.",
          "ألم شديد في سن سفلي أيسر منذ أربعة أيام، وبدأ تورم الوجه أمس.",
          true,
        ),
        fact(
          "fever",
          "hpi",
          "Systemic symptoms",
          "She feels feverish and tired.",
          "تشعر بالحمى والتعب.",
          true,
        ),
        fact(
          "opening",
          "hpi",
          "Mouth opening",
          "There is slight pain when opening her mouth.",
          "يوجد ألم بسيط عند فتح الفم.",
          true,
        ),
        fact(
          "airway",
          "hpi",
          "Breathing and swallowing",
          "She reports no difficulty breathing and no difficulty swallowing.",
          "لا تذكر صعوبة في التنفس أو البلع.",
          true,
        ),
        fact(
          "medical",
          "medical",
          "Medical history",
          "No known chronic disease.",
          "لا توجد أمراض مزمنة معروفة.",
          true,
        ),
        fact(
          "medication",
          "medications",
          "Medicines",
          "No regular medication.",
          "لا تتناول أدوية بانتظام.",
        ),
        fact(
          "allergies",
          "allergies",
          "Allergies",
          "No known allergies.",
          "لا توجد حساسيات معروفة.",
          true,
        ),
      ],
      examinations: [
        {
          id: "extraoral",
          name: "Airway and extraoral assessment",
          name_ar: "تقييم مجرى الهواء والفحص خارج الفم",
          result:
            "Temperature 38.1°C. Unilateral lower facial swelling. Mouth opening is 32 mm. Breathing and swallowing are normal at this assessment.",
          result_ar:
            "الحرارة 38.1 درجة مئوية. تورم أحادي الجانب في أسفل الوجه. فتحة الفم 32 مم. التنفس والبلع طبيعيان في هذا التقييم.",
          instructions:
            "Assess airway, swallowing, voice, floor of mouth, eye involvement, hydration, systemic status, and progression first.",
          interpretation:
            "Fever and facial swelling require urgent same-day clinical assessment. Any airway/swallowing compromise or deterioration requires emergency escalation.",
          image_path: "/cases/db-urg-005.svg",
          recommended: true,
        },
        {
          id: "intraoral",
          name: "Intraoral soft-tissue examination",
          name_ar: "فحص الأنسجة الرخوة داخل الفم",
          result:
            "Buccal vestibular swelling with fluctuance adjacent to a deeply carious mandibular left first molar. Floor of mouth is soft and not elevated; tongue appears normal.",
          result_ar:
            "تورم متموج في الدهليز الشدقي بجانب الرحى الأولى السفلية اليسرى ذات التسوس العميق. أرضية الفم لينة وغير مرتفعة واللسان طبيعي المظهر.",
          instructions:
            "Inspect the swelling and floor of mouth; document spread and relevant soft-tissue signs.",
          interpretation:
            "Localized fluctuant swelling is consistent with a localized abscess; assess extent and systemic involvement.",
          image_path: "",
          recommended: true,
        },
        {
          id: "percussion",
          name: "Percussion and palpation",
          name_ar: "القرع والجس",
          result:
            "Percussion and palpation are positive at the mandibular left first molar. A tender ipsilateral submandibular lymph node is present.",
          result_ar:
            "القرع والجس إيجابيان عند الرحى الأولى السفلية اليسرى. توجد عقدة لمفية تحت الفك مؤلمة في الجهة نفسها.",
          instructions: "Compare with adjacent teeth and assess regional nodes.",
          interpretation: "Supports an odontogenic source with regional inflammatory findings.",
          image_path: "",
          recommended: true,
        },
        {
          id: "radiograph",
          name: "Periapical radiograph",
          name_ar: "صورة حول ذروية",
          result: "A periapical radiolucency is present at the mandibular left first molar.",
          result_ar: "توجد شفافية حول ذروية عند الرحى الأولى السفلية اليسرى.",
          instructions: "Use imaging as an adjunct to clinical assessment.",
          interpretation:
            "Correlates with a pulpal/periapical source; it does not replace airway and systemic assessment.",
          image_path: "",
          recommended: true,
        },
      ],
      diagnosis:
        "Acute odontogenic infection associated with a likely necrotic mandibular first molar, with localized acute apical abscess and systemic involvement (fever/malaise). Educational diagnosis; urgency and disposition require clinician assessment.",
      pulpal_diagnosis: "",
      apical_diagnosis: "",
      differentials: [
        "Periodontal abscess",
        "Cellulitis from another odontogenic source",
        "Non-odontogenic facial swelling",
      ],
      reasoning:
        "Begin with airway, swallowing, floor-of-mouth, trismus, extent, and systemic status. The carious tooth, periapical radiolucency, percussion/palpation findings, and fluctuant vestibular swelling support an odontogenic source. Fever and malaise indicate systemic involvement; arrange urgent same-day care and source control. Escalate immediately if airway/swallowing compromise, floor-of-mouth elevation, rapidly progressive swelling, severe trismus, eye involvement, or systemic deterioration appears.",
      interpretation:
        "Localized acute apical abscess with systemic features is the intended educational interpretation. Do not classify as deep neck infection because the scripted floor of mouth is soft/not elevated and breathing/swallowing are normal; continue to reassess for progression.",
      radiographic_interpretation:
        "Periapical radiolucency associated with the carious mandibular left first molar. Radiographic appearance supports but does not alone determine the patient's urgency or disposition.",
      expected_findings:
        "Temperature 38.1°C, unilateral facial swelling, mild trismus (opening 32 mm), deep caries, fluctuant buccal vestibular swelling, tender ipsilateral node, positive percussion/palpation, periapical radiolucency, soft non-elevated floor of mouth, normal tongue, no breathing/swallowing difficulty.",
      critical_findings: [
        "Check and document airway and swallowing immediately",
        "Fever/malaise and facial swelling require urgent same-day clinician assessment",
        "Source control is central; antibiotics are not a substitute",
        "Escalate if airway, swallowing, floor-of-mouth, progressive trismus, eye, or systemic red flags develop",
      ],
      negative_findings: [
        "No current breathing difficulty",
        "No current swallowing difficulty",
        "Floor of mouth soft and not elevated",
        "Tongue appears normal",
      ],
      common_mistakes: [
        "Skipping airway and swallowing screening",
        "Sending home without urgent assessment despite fever and facial swelling",
        "Offering antibiotics alone without source control planning",
        "Calling this deep neck infection despite the scripted reassuring floor-of-mouth and airway findings",
        "Failing to explain emergency return signs",
      ],
      references: [
        reference(
          "ADA, Antibiotics for Dental Pain and Swelling Guideline (2019), https://www.ada.org/resources/research/science/evidence-based-dental-research/antibiotics-for-dental-pain-and-swelling — antibiotic stewardship and priority of definitive dental treatment; apply local rules.",
        ),
        reference(
          "SDCEP, Management of spreading or systemic infection, https://www.acutedentalproblems.sdcep.org.uk/guidance/overarching-principles/management-of-spreading-or-systemic-infection/ — recognize spread/systemic illness and urgent escalation.",
        ),
      ],
      treatment_plan:
        "Educational plan: immediate clinician-led assessment and urgent definitive source control (appropriate endodontic treatment, extraction, and/or drainage according to findings and scope). Fever/systemic involvement may support adjunctive antibiotics under local guidance; choose and prescribe only by an authorized clinician after medical/allergy review. Refer to emergency medical care for airway/swallowing compromise, floor-of-mouth elevation, rapid progression, severe trismus, eye involvement, suspected sepsis, or deterioration.",
      follow_up:
        "Arrange close clinician-directed review based on severity and treatment; give explicit instructions to seek emergency care if breathing/swallowing difficulty, rapidly increasing swelling, confusion, dehydration, or worsening systemic symptoms develop.",
      patient_education:
        "Explain the need to treat the source and monitor swelling; do not promise antibiotics alone will resolve the infection.",
      rubric: rubric({
        reasoning: [
          "Identifies odontogenic source from combined findings",
          "Distinguishes localized swelling from possible spreading infection and reassesses risk",
        ],
        diagnosis: [
          "Recognizes localized acute apical abscess with systemic involvement as the educational diagnosis",
          "States uncertainty and does not overcall deep-space infection",
        ],
        radiograph: [
          "Correlates periapical radiolucency with the clinical source",
          "Does not let imaging replace airway assessment",
        ],
        treatment: [
          "Plans urgent same-day source control under supervision",
          "Identifies emergency escalation signs and antibiotic stewardship",
        ],
        communication: ["Gives clear safety-net advice and confirms the patient understands"],
      }),
    },
  },
];
