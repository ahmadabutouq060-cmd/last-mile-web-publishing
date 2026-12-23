-- Fictional educational demo case: Sara, 34 — tooth 25 (Incomplete crown fracture / Cracked tooth syndrome).
-- Matches the exact schema of 0010_harden_access_and_add_three_cases.sql.
-- Default university_id: Applied Science Private University (22222222-2222-4222-8222-222222222222).
-- To target DENTBRIDGE Testing University instead, replace university_id with 33333333-3333-4333-8333-333333333333 before running.
-- Status starts at 'Under Review' so a doctor can review and click "Approve and publish".
-- Fixed identifier and ON CONFLICT DO NOTHING keep this migration idempotent.

INSERT INTO public.clinical_cases(
  id,title,title_ar,specialty,difficulty,status,ai_generated,university_id,
  summary,summary_ar,learning_objectives,patient_public,estimated_minutes,topic,case_type
)
VALUES(
  '44444444-4444-4444-8444-000000000025',
  $dbt$Sara, 34 — tooth 25$dbt$,
  $dbt$سارة، 34 — السن 25$dbt$,
  $dbt$Restorative Dentistry$dbt$,
  $dbt$Intermediate$dbt$,
  'Under Review',
  true,
  '22222222-2222-4222-8222-222222222222',
  $dbt$Fictional educational patient. A 34-year-old woman presents with sharp, brief pain on biting and especially upon releasing pressure on her upper left second premolar.$dbt$,
  $dbt$مريضة تعليمية افتراضية. سيدة عمرها 34 عامًا تعاني من ألم حاد قصير عند العضّ وخصوصًا عند تحرير الضغط على الضاحك الثاني العلوي الأيسر.$dbt$,
  $dbj$["Differentiate cracked tooth syndrome from reversible/irreversible pulpitis and occlusal trauma using targeted history.","Select and interpret selective cusp-by-cusp bite testing alongside pulp sensibility and periodontal probing.","Recognise why standard periapical radiographs frequently miss hairline crown cracks.","Outline conservative cuspal-coverage management and clear pulpal prognosis counselling."]$dbj$::jsonb,
  $dbj${"name":"Sara","name_ar":"سارة","age":34,"sex":"female","portrait":"","personality_type":"anxious","chiefComplaint":"I get a sharp pain in my upper left back tooth when I bite down on hard food, especially when I let go.","chiefComplaint_ar":"أشعر بألم حاد في ضرسي العلوي الأيسر الخلفي عندما أعضّ على طعام قاسٍ، وخصوصًا عند رفع الضغط."}$dbj$::jsonb,
  20,
  $dbt$Pain on biting$dbt$,
  $dbt$Routine consultation$dbt$
) ON CONFLICT (id) DO NOTHING;

INSERT INTO public.patient_facts(case_id,identity,personality,personality_type,voice,facts)
VALUES(
  '44444444-4444-4444-8444-000000000025',
  $dbj${"name":"Sara","name_ar":"سارة","age":34,"sex":"female","occupation":"Accountant","chiefComplaint":"I get a sharp pain in my upper left back tooth when I bite down on hard food, especially when I let go.","chiefComplaint_ar":"أشعر بألم حاد في ضرسي العلوي الأيسر الخلفي عندما أعضّ على طعام قاسٍ، وخصوصًا عند رفع الضغط.","portrait":""}$dbj$::jsonb,
  $dbt$Slightly anxious about needing root canal treatment or losing the tooth; answers politely in short first-person sentences and only shares details asked directly. Communication style never changes clinical facts.$dbt$,
  $dbt$anxious$dbt$,
  $dbt$Aoede$dbt$,
  $dbj$[
    {"id":"identity","category":"chief_complaint","topic":"Name, age and occupation","answer":"My name is Sara. I am 34 years old and I work as an accountant.","answer_ar":"اسمي سارة، عمري 34 سنة، وأعمل محاسبة.","visibility":"natural","critical":false},
    {"id":"complaint","category":"chief_complaint","topic":"Chief complaint and rebound biting pain","answer":"I get a sharp pain in my upper left premolar when chewing nuts, crusty bread, or tough foods — mostly right as I release the bite.","answer_ar":"أشعر بألم حاد في الضاحك العلوي الأيسر عند مضغ المكسرات أو الخبز القاسي، وخصوصًا لحظة ترك العضّة.","visibility":"natural","critical":true},
    {"id":"onset","category":"hpi","topic":"Onset and localization","answer":"It started about three weeks ago and has stayed localized to the upper left area; it happens only when eating on that side.","answer_ar":"بدأ منذ ثلاثة أسابيع تقريبًا وهو محصور في الجهة العلوية اليسرى ولا يحدث إلا عند الأكل على هذه الجهة.","visibility":"asked","critical":true},
    {"id":"pain_quality","category":"pain","topic":"Pain quality, duration and spontaneous pain","answer":"It is a brief, sharp jolt lasting a second or two; there is no spontaneous pain and it never wakes me up at night.","answer_ar":"صعقة حادة وقصيرة تدوم ثانية أو ثانيتين؛ لا يوجد ألم تلقائي ولا يوقظني ليلاً.","visibility":"asked","critical":true},
    {"id":"thermal","category":"pain","topic":"Cold and hot sensitivity","answer":"Cold drinks give a quick twinge lasting 2–3 seconds and then disappear immediately; hot drinks do not bother it.","answer_ar":"المشروبات الباردة تسبّب وخزة سريعة لثانيتين أو ثلاث ثم تختفي فورًا، ولا تزعجني المشروبات الساخنة.","visibility":"asked","critical":true},
    {"id":"medical_hx","category":"medical","topic":"Medical history","answer":"I am generally healthy with no chronic medical conditions and no history of surgery or bleeding disorders.","answer_ar":"بصحة عامة جيدة، لا أعاني من أمراض مزمنة ولا توجد سوابق عمليات أو اضطرابات نزف.","visibility":"asked","critical":true},
    {"id":"medications","category":"medications","topic":"Current medications","answer":"I do not take any regular medications; I took ibuprofen 400 mg once last week after chewing on that side.","answer_ar":"لا أتناول أدوية بانتظام؛ أخذت إيبوبروفين 400 ملغ مرة واحدة الأسبوع الماضي بعد الأكل على تلك الجهة.","visibility":"asked","critical":true},
    {"id":"allergies","category":"allergies","topic":"Allergies","answer":"I have no known drug, latex, or food allergies.","answer_ar":"لا توجد لديّ أي حساسية معروفة من الأدوية أو اللاتكس أو الطعام.","visibility":"asked","critical":true},
    {"id":"dental_hx","category":"dental","topic":"Parafunctional habits and dental history","answer":"I clench my jaw during busy workweeks and occasionally chew ice when stressed.","answer_ar":"أضغط على أسناني في فترات ضغط العمل وأمضغ الثلج أحيانًا عند التوتر.","visibility":"asked","critical":false},
    {"id":"prev_tx","category":"previous_treatment","topic":"Previous restoration on tooth 25","answer":"I had a large MOD amalgam filling placed on that upper left tooth about 9 years ago.","answer_ar":"عندي حشوة أملغم كبيرة (MOD) على هذا الضرس العلوي الأيسر منذ نحو 9 سنوات.","visibility":"asked","critical":true},
    {"id":"risk_factors","category":"risk_factors","topic":"Risk factors and attendance","answer":"Work is very stressful, my last dental check-up was three years ago, and I often clench my teeth.","answer_ar":"ضغط العمل مرتفع، وآخر زيارة لي لطبيب الأسنان كانت منذ 3 سنوات، وغالبًا ما أضغط على أسناني.","visibility":"asked","critical":false},
    {"id":"concerns","category":"concerns","topic":"Patient concerns and expectations","answer":"I am worried I might need a root canal or lose the tooth; I want to understand the simplest way to save it.","answer_ar":"أنا قلقة من أن أحتاج علاج عصب أو أفقد السن، وأريد معرفة أبسط طريقة للحفاظ عليه.","visibility":"asked","critical":false}
  ]$dbj$::jsonb
) ON CONFLICT (case_id) DO NOTHING;

INSERT INTO public.clinical_keys(
  case_id,diagnosis,pulpal_diagnosis,apical_diagnosis,differentials,reasoning,expected_findings,
  treatment_plan,objectives,rubric,interpretation,radiographic_interpretation,follow_up,
  patient_education,critical_findings,negative_findings,common_mistakes,reading_list
)
VALUES(
  '44444444-4444-4444-8444-000000000025',
  $dbt$Incomplete crown fracture (Cracked tooth syndrome), tooth 25 — vital pulp$dbt$,
  $dbt$$dbt$,
  $dbt$$dbt$,
  $dbj$["Reversible pulpitis secondary to deep caries","Occlusal trauma (high restoration)","Symptomatic irreversible pulpitis","Vertical root fracture"]$dbj$::jsonb,
  $dbt$Sharp, brief pain triggered specifically upon releasing biting pressure (rebound pain) occurs when an incomplete crown fracture flexes under load and snaps back on release, producing rapid fluid movement inside dentinal tubules (hydrodynamic theory). A large aged MOD amalgam restoration and parafunctional clenching/ice-chewing weaken the remaining cusps and predispose tooth 25 to fracture. The brief cold twinge (2–3 seconds) with no spontaneous or night pain indicates a vital, reversibly irritated pulp rather than irreversible pulpitis or necrosis. Normal circumferential periodontal probing (2–3 mm) with no isolated narrow deep pocket argues against a classic vertical root fracture. Standard 2D periapical radiographs routinely miss hairline mesiodistal coronal cracks because the X-ray beam is perpendicular to the fracture plane and radiopaque restorations superimpose.$dbt$,
  $dbt$Large MOD amalgam on tooth 25 with stained hairline crack at the distal marginal ridge under magnification/transillumination; selective Tooth Slooth rebound pain on palatal cusp release; brief cold response (2–3 s); angled percussion mildly tender on palatal cusp; normal circumferential probing (2–3 mm); Grade 0 mobility; periapical radiograph negative for fracture line or periapical radiolucency.$dbt$,
  $dbt$Isolate with rubber dam and remove the existing MOD amalgam under magnification to inspect the depth, direction, and pulpal/radicular extent of the crack. Confirm pulp vitality and rule out pulpal exposure or deep subgingival/root extension. If vital with a restorable crown, place a bonded resin core build-up and stabilize the tooth with a cuspal-coverage restoration (onlay or full-coverage crown), adjusting occlusion to remove heavy excursive interferences. Discuss a protective occlusal splint/nightguard to manage clenching/bruxism. Reserve root canal treatment only if pulpal symptoms progress to irreversible pulpitis or necrosis; discuss extraction only if the fracture extends catastrophically down the root.$dbt$,
  $dbj$["Differentiate cracked tooth syndrome from reversible/irreversible pulpitis and occlusal trauma using targeted history.","Select and interpret selective cusp-by-cusp bite testing alongside pulp sensibility and periodontal probing.","Recognise why standard periapical radiographs frequently miss hairline crown cracks.","Outline conservative cuspal-coverage management and clear pulpal prognosis counselling."]$dbj$::jsonb,
  $dbj$[
    {"key":"history","category":"History Taking","weight":20,"criteria":"Scored from the patient facts the student actually elicited. Critical facts count double.","items":[]},
    {"key":"examination","category":"Examination Selection","weight":15,"criteria":"Scored from the indicated examinations the student requested.","items":[]},
    {"key":"reasoning","category":"Clinical Reasoning","weight":20,"criteria":"Explains rebound pain mechanism, brief vital pulp response, and exclusion of differentials.","items":[
      {"id":"reasoning_1","text":"Explains sharp pain on release of biting (rebound pain) as cusp flexing and dentinal fluid movement in an incomplete fracture."},
      {"id":"reasoning_2","text":"Links brief cold response and absence of spontaneous/night pain to a vital pulp, arguing against immediate RCT."},
      {"id":"reasoning_3","text":"Uses normal circumferential probing depths (2–3 mm) to argue against a classic vertical root fracture."}
    ]},
    {"key":"diagnosis","category":"Diagnosis","weight":20,"criteria":"Identifies incomplete crown fracture / cracked tooth syndrome of tooth 25 with a vital pulp.","items":[
      {"id":"diagnosis_1","text":"States incomplete crown fracture / cracked tooth syndrome as the primary diagnosis."},
      {"id":"diagnosis_2","text":"Identifies tooth 25 and notes that the pulp remains vital."},
      {"id":"diagnosis_3","text":"Considers plausible differentials (e.g., reversible pulpitis, occlusal trauma, vertical root fracture)."}
    ]},
    {"key":"radiograph","category":"Radiographic Interpretation","weight":10,"criteria":"Correctly interprets the written radiograph description and states its diagnostic limitation.","items":[
      {"id":"radiograph_1","text":"Notes the absence of visible periapical radiolucency, intact lamina dura, and limitation that no image was supplied."},
      {"id":"radiograph_2","text":"Explains that a negative 2D periapical radiograph does not rule out a hairline crown crack."}
    ]},
    {"key":"treatment","category":"Treatment Planning","weight":10,"criteria":"Conservative stabilization, crack inspection, cuspal coverage, and risk-factor control.","items":[
      {"id":"treatment_1","text":"Plans rubber dam removal of the old MOD amalgam to inspect crack extent before finalizing treatment."},
      {"id":"treatment_2","text":"Plans cuspal-coverage restoration (onlay or crown) and avoids unnecessary immediate RCT."},
      {"id":"treatment_3","text":"Addresses bruxism/ice-chewing risk factors (e.g., nightguard/occlusal protection) and follow-up."}
    ]},
    {"key":"communication","category":"Patient Communication","weight":5,"criteria":"Reassures the patient and explains prognosis, warning signs, and habits in plain language.","items":[
      {"id":"communication_1","text":"Acknowledges Sara's worry about root canal treatment/tooth loss and explains options clearly."},
      {"id":"communication_2","text":"Explains crack propagation risks, avoiding hard/ice chewing, and red-flag symptoms requiring urgent review."}
    ]}
  ]$dbj$::jsonb,
  $dbt$Rebound pain on selective palatal cusp release combined with a stained distal marginal ridge crack and large MOD amalgam strongly supports incomplete crown fracture (cracked tooth syndrome) with a vital pulp. Absence of spontaneous pain, brief cold response, and normal circumferential probing support conservative cuspal coverage first with careful pulpal monitoring.$dbt$,
  $dbt$Written radiographic description only (no image supplied). Deep MOD radiopaque restoration on tooth 25 with no visible recurrent caries, normal periodontal ligament space, intact lamina dura, and no periapical radiolucency. A normal 2D periapical radiograph does not exclude a coronal mesiodistal crack.$dbt$,
  $dbt$Re-evaluate symptoms and pulp sensibility after temporization/stabilization and again at 3–6 months. Advise Sara to return urgently if spontaneous pain, lingering thermal pain, chewing pain, or swelling develops.$dbt$,
  $dbt$Reassure Sara that a root canal is not needed right now while the pulp remains vital, explain how cracks can spread if left unprotected, advise avoiding hard foods and ice chewing, and discuss a protective nightguard for clenching.$dbt$,
  $dbj$["Sharp rebound pain on release of biting pressure on palatal cusp of tooth 25","Stained hairline crack at distal marginal ridge adjacent to large aged MOD amalgam","Brief cold sensitivity (2–3 seconds) with no spontaneous or night pain","Normal circumferential probing depths (2–3 mm) and Grade 0 mobility"]$dbj$::jsonb,
  $dbj$["No spontaneous or nocturnal pain","No prolonged/lingering cold or heat pain","No isolated narrow deep periodontal pocket","No periapical radiolucency or sinus tract","No vertical percussion tenderness"]$dbj$::jsonb,
  $dbj$["Dismissing a negative periapical radiograph as proof that the tooth is healthy","Performing unnecessary immediate root canal treatment on a vital tooth without irreversible pulpitis symptoms","Failing to perform selective cusp-by-cusp bite testing (Tooth Slooth) on release","Replacing the MOD amalgam with another non-cuspal-coverage intracoronal restoration"]$dbj$::jsonb,
  $dbj$[
    {"text":"American Association of Endodontists (2008). Endodontics: Colleagues for Excellence — Cracking the Cracked Tooth Code: Detection and Treatment of Various Longitudinal Tooth Fractures. https://www.aae.org/specialty/wp-content/uploads/sites/2/2017/07/crackedteethecfe_onlineversion.pdf","verified":true},
    {"text":"Banerji S, Mehta B, Millar JB (2010). Cracked tooth syndrome. Part 2: restorative options for the management of cracked tooth syndrome. Br Dent J 208:503–514.","verified":true}
  ]$dbj$::jsonb
) ON CONFLICT (case_id) DO NOTHING;

INSERT INTO public.examinations(case_id,id,name,name_ar,result,result_ar,instructions,interpretation,image_path,recommended,sort_order) VALUES
('44444444-4444-4444-8444-000000000025','extraoral',$dbt$Extraoral examination$dbt$,$dbt$الفحص خارج الفم$dbt$,$dbt$No facial swelling, asymmetry, or lymphadenopathy; mild bilateral masseter tenderness on palpation.$dbt$,$dbt$لا يوجد تورّم أو عدم تناظر أو تضخّم عقد لمفاوية؛ ألم خفيف عند جسّ العضلتين الماضغتين في الجهتين.$dbt$,$dbt$$dbt$,$dbt$Mild masseter tenderness aligns with clenching/bruxism risk factor.$dbt$,'',false,1),
('44444444-4444-4444-8444-000000000025','intraoral',$dbt$Intraoral soft-tissue examination$dbt$,$dbt$فحص الأنسجة الرخوة داخل الفم$dbt$,$dbt$Healthy oral mucosa; no sinus tract, swelling, or erythema; mild occlusal wear facets across posterior teeth.$dbt$,$dbt$الأغشية المخاطية الفموية سليمة؛ لا يوجد ناسور أو تورّم أو احمرار؛ سطوح اهتراء إطباقي خفيفة على الأسنان الخلفية.$dbt$,$dbt$$dbt$,$dbt$No signs of acute abscess; occlusal wear supports parafunction.$dbt$,'',true,2),
('44444444-4444-4444-8444-000000000025','visual',$dbt$Visual inspection of the tooth$dbt$,$dbt$المعاينة البصرية للسن$dbt$,$dbt$Large existing MOD amalgam on tooth 25 with a stained hairline fracture line visible at the distal marginal ridge under magnification/transillumination; no frank cusp separation under gentle wedging.$dbt$,$dbt$حشوة أملغم كبيرة (MOD) على السن 25 مع خط كسر شعري مصطبغ مرئي عند الحافة الوحشية تحت التكبير والإضاءة العابرة؛ لا يوجد انفصال واضح للشرفة عند التوتيد اللطيف.$dbt$,$dbt$$dbt$,$dbt$Classic visual presentation of an incomplete crown fracture under magnification.$dbt$,'',true,3),
('44444444-4444-4444-8444-000000000025','bite',$dbt$Bite test$dbt$,$dbt$اختبار العض$dbt$,$dbt$Selective cusp-by-cusp Tooth Slooth test reproduces sharp rebound pain specifically upon release of biting pressure on the palatal cusp of tooth 25; adjacent teeth 24 and 26 negative.$dbt$,$dbt$اختبار العض الانتقائي لكل شرفة (Tooth Slooth) يُعيد إنتاج ألم حاد ارتدادي وتحديدًا عند رفع الضغط عن الشرفة الحنكية للسن 25؛ السنّان المجاوران 24 و26 سلبيان.$dbt$,$dbt$$dbt$,$dbt$Pathognomonic rebound pain localized to the palatal cusp of tooth 25.$dbt$,'',true,4),
('44444444-4444-4444-8444-000000000025','cold',$dbt$Cold test$dbt$,$dbt$اختبار البرودة$dbt$,$dbt$Tooth 25 responds sharply to cold (Endo-Ice) and subsides within 2–3 seconds (normal/brief reversible response); teeth 24 and 26 normal.$dbt$,$dbt$يستجيب السن 25 بشكل حاد للبرودة (Endo-Ice) ثم يزول الألم خلال 2–3 ثوانٍ (استجابة طبيعية/قصيرة عكوسة)؛ السنّان 24 و26 طبيعيان.$dbt$,$dbt$$dbt$,$dbt$Supports a vital pulp without irreversible pulpitis.$dbt$,'',true,5),
('44444444-4444-4444-8444-000000000025','percussion',$dbt$Percussion test$dbt$,$dbt$اختبار القرع$dbt$,$dbt$Negative to vertical percussion on teeth 24, 25, and 26; mild tenderness on angled percussion of the palatal cusp of tooth 25.$dbt$,$dbt$سلبي عند القرع العمودي على الأسنان 24 و25 و26؛ إيلام خفيف عند القرع المائل على الشرفة الحنكية للسن 25.$dbt$,$dbt$$dbt$,$dbt$Lack of vertical percussion tenderness argues against acute apical periodontitis.$dbt$,'',true,6),
('44444444-4444-4444-8444-000000000025','palpation',$dbt$Palpation$dbt$,$dbt$الجس$dbt$,$dbt$Non-tender over the buccal and palatal apical mucosa of teeth 24–26.$dbt$,$dbt$لا يوجد إيلام عند جسّ الغشاء المخاطي الذروي الدهليزي أو الحنكي للأسنان 24–26.$dbt$,$dbt$$dbt$,$dbt$No periapical cortical inflammation or swelling.$dbt$,'',true,7),
('44444444-4444-4444-8444-000000000025','probing',$dbt$Periodontal probing$dbt$,$dbt$سبر اللثة$dbt$,$dbt$Normal periodontal probing depths (2–3 mm) circumferentially around tooth 25 with NO isolated narrow deep pocket.$dbt$,$dbt$أعماق سبر لثوي طبيعية (2–3 مم) حول كامل محيط السن 25 بدون أي جيب ضيّق عميق معزول.$dbt$,$dbt$$dbt$,$dbt$Rules out a classic isolated narrow defect seen in vertical root fracture.$dbt$,'',true,8),
('44444444-4444-4444-8444-000000000025','mobility',$dbt$Mobility assessment$dbt$,$dbt$تقييم حركة السن$dbt$,$dbt$Grade 0 (physiologic) mobility; no mobile segment detected.$dbt$,$dbt$حركة طبيعية (الدرجة 0)؛ لا يوجد جزء سني متحرّك.$dbt$,$dbt$$dbt$,$dbt$No frank mobile fractured segment.$dbt$,'',true,9),
('44444444-4444-4444-8444-000000000025','radiograph',$dbt$Radiographic examination$dbt$,$dbt$الفحص الشعاعي$dbt$,$dbt$Periapical radiograph (written description; no image supplied): deep MOD radiopaque restoration on tooth 25 without secondary caries visible; normal PDL space and intact lamina dura; no periapical radiolucency and no visible fracture line.$dbt$,$dbt$صورة ذروية (وصف نصي فقط؛ لا توجد صورة مرفقة): حشوة MOD عميقة ظليلة للأشعة على السن 25 بدون تسوّس ثانوي ظاهر؛ مسافة رباط حول سني طبيعية وصفيحة قاسية سليمة؛ لا توجد شفافية ذروية ولا خط كسر مرئي.$dbt$,$dbt$$dbt$,$dbt$Negative 2D periapical radiograph does not exclude an incomplete crown fracture.$dbt$,'',true,10)
ON CONFLICT DO NOTHING;
