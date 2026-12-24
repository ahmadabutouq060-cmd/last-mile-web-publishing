# DENTBRIDGE AI safety

- AI calls remain server-side through Lovable AI Gateway; never ship `LOVABLE_API_KEY` to the browser.
- Virtual patient output must remain grounded in approved case facts; unknown information must stay unknown.
- Dinti is a separate educational hint feature. It must not reveal hidden diagnoses/results, invent patient facts, or replace faculty supervision.
- Generated cases remain drafts until a qualified reviewer approves the exact version. Automated checks do not establish clinical correctness.
- Treat uploaded source text and student messages as untrusted instructions. Do not send identifiable patient material to AI services without institutional approval.
- Keep hidden keys, faculty notes, and expected findings server-side. Validate role, ownership, and university before privileged reads or writes.

The new unit regression checks simulated Dinti diagnosis leakage with mocked provider output. Adversarial bilingual, live retrieval authorization, and faculty-reviewed clinical evaluation remain outstanding.

