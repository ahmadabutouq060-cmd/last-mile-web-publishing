# DENTBRIDGE AI safety

- AI calls remain server-side through Lovable AI Gateway; never ship `LOVABLE_API_KEY` to the browser.
- Virtual patient output must remain grounded in approved case facts; unknown information must stay unknown.
- Dinti is a separate educational hint feature. It must not reveal hidden diagnoses/results, invent patient facts, or replace faculty supervision.
- Generated cases remain drafts until a qualified reviewer approves the exact version. Automated checks do not establish clinical correctness.
- Treat uploaded source text and student messages as untrusted instructions. Do not send identifiable patient material to AI services without institutional approval.
- Keep hidden keys, faculty notes, and expected findings server-side. Validate role, ownership, and university before privileged reads or writes.

The new unit regression checks simulated Dinti diagnosis leakage with mocked provider output. Adversarial bilingual, live retrieval authorization, and faculty-reviewed clinical evaluation remain outstanding.

## Final continuation boundaries

- Dinti remains a limited, one-step guided hint during an active case. It is not a conversational tutor backed by approved source retrieval, and it must not be described as one.
- Case generation can create a fictional draft, but the source document ingestion, exact page/section citations, extraction-provider/OCR scanning, and durable source-version link do not exist yet.
- A generic fictional patient portrait is not diagnostic evidence. The publication gate requires a patient portrait and a clinician-reviewed examination image; it does not establish that the image is a genuine radiograph or that the clinical content is correct.
- The invitation origin is server-configured with `APP_URL`; hosted deployment must set it to the verified canonical HTTPS origin.
- No live AI request, image output quality review, clinician validation, production schema update, or deployment is claimed.
