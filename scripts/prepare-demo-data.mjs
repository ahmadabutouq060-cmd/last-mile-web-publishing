import { writeFileSync } from "node:fs";
import { STARTER_CASES } from "../src/lib/starter-cases.server.ts";
import {
  casePayloadSchema,
  combinedDiagnosis,
  publicPatient,
  validateCasePayload,
} from "../src/lib/clinical.ts";

// Generates reviewable, idempotent DML. It does not connect to a database or create users.
const sources = [
  "AAE Position Statement on Vital Pulp Therapy (2021), https://www.aae.org/wp-content/uploads/2021/05/VitalPulpTherapyPositionStatement_v2.pdf — sensibility, diagnosis limitations and supervised treatment selection.",
  "ADA Caries Risk Assessment and Management, https://www.ada.org/resources/ada-library/oral-health-topics/caries-risk-assessment-and-management — caries risk assessment and prevention.",
];
const cases = STARTER_CASES.slice(0, 2).map((item, index) => {
  const p = structuredClone(item.payload);
  p.title = `[DEMO] ${p.title}`;
  p.title_ar = `[DEMO] ${p.title_ar}`;
  p.summary = `SYNTHETIC SOFTWARE TEST DATA; faculty clinical validation pending. ${p.summary}`;
  p.summary_ar = `بيانات اصطناعية لاختبار النظام؛ بانتظار المراجعة السريرية. ${p.summary_ar}`;
  p.references = [{ text: sources[index], verified: true }];
  p.diagnosis = combinedDiagnosis(p.pulpal_diagnosis, p.apical_diagnosis, p.diagnosis);
  const parsed = casePayloadSchema.parse(p);
  const problems = validateCasePayload(parsed);
  if (problems.length) throw new Error(`${item.code}: ${problems.join(" ")}`);
  return {
    code: `DEMO-${item.code}`,
    payload: { ...parsed, patient_public: publicPatient(parsed) },
  };
});
const json = JSON.stringify(cases).replaceAll("'", "''");
const sql = `-- Synthetic QA data only. Run after reviewing in the intended ASU database.
-- Existing cases are preserved. Reruns skip the ASU demo titles.
begin;
do $seed$
declare actor uuid; uni uuid; item jsonb; created uuid;
begin
 perform pg_advisory_xact_lock(hashtext('dentbridge:demo-seed:ASU'));
 if (select count(*) from public.user_roles where role='super_admin')<>1 then raise exception 'Seed requires exactly one authorized super_admin'; end if;
 select user_id into actor from public.user_roles where role='super_admin';
 select id into uni from public.universities where join_code='ASU';
 if actor is null or uni is null then raise exception 'ASU and authorized owner must exist'; end if;
 if not exists(select 1 from public.user_roles where user_id=actor and role='super_admin') then raise exception 'Owner must be super_admin'; end if;
 if exists(select 1 from public.profiles where id=actor and university_id is not null and university_id<>uni) then raise exception 'Owner belongs to another university'; end if;
 update public.profiles set university_id=uni where id=actor and university_id is null;
 perform set_config('request.jwt.claim.sub', actor::text, true);
 perform set_config('request.jwt.claims', jsonb_build_object('sub',actor,'role','authenticated')::text,true);
 for item in select value from jsonb_array_elements('${json}'::jsonb) loop
   if exists(select 1 from public.clinical_cases where university_id=uni and title=item->'payload'->>'title') then continue; end if;
   -- Use the existing case-writing RPC, preserving its patient/key/exam contract.
   created := public.save_clinical_case(null, item->'payload', false);
   -- Keep the RPC-generated ID and identify future reruns by university and demo title.
   update public.clinical_cases set status='Published', approved_by=null, approved_at=null,
     published_at=now(), review_comments='Synthetic QA administrative release only; faculty clinical validation pending.'
     where id=created;
   insert into public.audit_logs(actor_id,action,target_type,target_id,target_label,notes)
     values(actor,'demo.seed','case',created::text,item->'payload'->>'title','User-authorized synthetic QA data; no clinical approval asserted.');
 end loop;
end $seed$;
commit;
`;
writeFileSync("data/demo-cases.sql", sql);
writeFileSync("data/demo-cases.json", JSON.stringify(cases, null, 2) + "\n");
console.log(`Prepared ${cases.length} validated synthetic cases.`);
