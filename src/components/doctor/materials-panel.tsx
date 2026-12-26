import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { FileText, Sparkles, Upload } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DIFFICULTIES, SPECIALTIES } from "@/lib/clinical";
import {
  generateCaseFromMaterial,
  getCourseMaterials,
  registerCourseMaterial,
} from "@/lib/dentbridge.functions";
import { useI18n, useLabel } from "@/lib/i18n";

export function CourseMaterialsPanel() {
  const { tr, lang } = useI18n();
  const label = useLabel();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const listFn = useServerFn(getCourseMaterials);
  const registerFn = useServerFn(registerCourseMaterial);
  const generateFn = useServerFn(generateCaseFromMaterial);

  const [filename, setFilename] = useState("");
  const [extractedText, setExtractedText] = useState("");
  const [specialty, setSpecialty] = useState<(typeof SPECIALTIES)[number]>("Endodontics");
  const [difficulty, setDifficulty] = useState<(typeof DIFFICULTIES)[number]>("Intermediate");
  const [instructions, setInstructions] = useState("");

  const list = useQuery({
    queryKey: ["doctor", "materials"],
    queryFn: () => listFn(),
  });

  const register = useMutation({
    mutationFn: () =>
      registerFn({
        data: {
          filename: filename.trim(),
          mimeType: "text/plain",
          sizeBytes: Math.max(1, new TextEncoder().encode(extractedText).byteLength),
          extractedText: extractedText.trim(),
        },
      }),
    onSuccess: async (res) => {
      setFilename("");
      setExtractedText("");
      toast.success(
        res.reused
          ? tr(
              "Identical material already extracted — reusing existing passages.",
              "المادة مستخرجة مسبقًا — تمت إعادة استخدام المقاطع الموجودة.",
            )
          : tr(
              "Material saved and extracted into source passages.",
              "تم حفظ المادة واستخراج مقاطع المصدر.",
            ),
      );
      await qc.invalidateQueries({ queryKey: ["doctor", "materials"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const generate = useMutation({
    mutationFn: (materialId: string) =>
      generateFn({
        data: { materialId, specialty, difficulty, instructions: instructions.trim() },
      }),
    onSuccess: async (res) => {
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        tr(
          `AI Draft created with ${res.linkedPassages} linked source passages. Review before publishing.`,
          `تم إنشاء مسودة حالة مرتبطة بـ ${res.linkedPassages} مقاطع مصدر. راجعها قبل النشر.`,
        ),
      );
      await qc.invalidateQueries({ queryKey: ["doctor"] });
      navigate({ to: "/review/$id", params: { id: res.id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = list.data ?? [];

  return (
    <div className="grid gap-6">
      <section className="card">
        <h2 className="card-title flex items-center gap-2">
          <Upload size={16} className="text-primary" />
          {tr("Add course material for case generation", "إضافة مادة دراسية لتوليد الحالات")}
        </h2>
        <p className="muted mt-1 text-sm">
          {tr(
            "Paste extracted lecture notes or text content (PDF/DOCX/PPTX binary extraction requires server worker setup). Each unique document is checksummed and stored once as source passages for draft cases.",
            "الصق محتوى المحاضرة أو النص المستخرج. تُخزَّن كل مادة فريدة مرة واحدة كمقاطع مصدر لتوليد مسودات الحالات، ولا تُنشر أي حالة قبل اعتماد الطبيب.",
          )}
        </p>
        <form
          className="mt-4 grid gap-3"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (!filename.trim() || extractedText.trim().length < 20) return;
            register.mutate();
          }}
        >
          <div className="field max-w-md">
            <label htmlFor="material-name">{tr("Document title / filename", "عنوان الملف")}</label>
            <input
              id="material-name"
              required
              maxLength={200}
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              placeholder={tr("e.g. Endodontics-Lecture-4.txt", "مثال: محاضرة-علاج-العصب-4.txt")}
            />
          </div>
          <div className="field">
            <label htmlFor="material-text">
              {tr("Extracted course content", "المحتوى الدراسي المستخرج")}
            </label>
            <textarea
              id="material-text"
              rows={5}
              required
              minLength={20}
              maxLength={120000}
              dir="auto"
              value={extractedText}
              onChange={(e) => setExtractedText(e.target.value)}
              placeholder={tr(
                "Paste verified lecture text here (minimum 20 characters)…",
                "الصق نص المحاضرة الموثّق هنا (20 حرفًا على الأقل)…",
              )}
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              className="primary-button"
              disabled={register.isPending || !filename.trim() || extractedText.trim().length < 20}
            >
              {register.isPending
                ? tr("Saving passages…", "جارٍ حفظ المقاطع…")
                : tr("Save & extract passages", "حفظ واستخراج المقاطع")}
            </button>
          </div>
        </form>
      </section>

      <section className="card">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="card-title flex items-center gap-2">
              <FileText size={16} className="text-primary" />
              {tr(`Stored materials (${rows.length})`, `المواد المحفوظة (${rows.length})`)}
            </h2>
            <p className="muted mt-1 text-xs">
              {tr(
                "Generated cases are always saved as private AI Drafts linked to source passages.",
                "تُحفظ الحالات المولّدة دائمًا كمسودات خاصة مرتبطة بمقاطع المصدر.",
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Select
              value={specialty}
              onValueChange={(v) => setSpecialty(SPECIALTIES.find((x) => x === v) ?? "Endodontics")}
            >
              <SelectTrigger className="w-44" aria-label={tr("Specialty", "التخصص")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SPECIALTIES.map((o) => (
                  <SelectItem key={o} value={o}>
                    {label(o)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={difficulty}
              onValueChange={(v) =>
                setDifficulty(DIFFICULTIES.find((x) => x === v) ?? "Intermediate")
              }
            >
              <SelectTrigger className="w-36" aria-label={tr("Difficulty", "المستوى")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DIFFICULTIES.map((o) => (
                  <SelectItem key={o} value={o}>
                    {label(o)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="field mt-3 max-w-xl">
          <label htmlFor="material-instructions">
            {tr("Optional focus instructions", "توجيهات تركيز اختيارية")}
          </label>
          <input
            id="material-instructions"
            maxLength={1000}
            dir="auto"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder={tr(
              "e.g. Focus on cold test differentiation and red-flag referral criteria.",
              "مثال: ركّز على التفريق باختبار البرودة ومعايير التحويل العاجل.",
            )}
          />
        </div>

        {list.isLoading ? (
          <p className="muted mt-4 text-sm">{tr("Loading materials…", "جارٍ تحميل المواد…")}</p>
        ) : list.isError ? (
          <div className="info-banner mt-4" role="alert">
            {tr("Could not load course materials.", "تعذّر تحميل المواد الدراسية.")}
          </div>
        ) : rows.length === 0 ? (
          <p className="muted mt-4 text-sm">
            {tr("No course materials registered yet.", "لم تُسجَّل أي مواد دراسية بعد.")}
          </p>
        ) : (
          <ul className="mt-4 grid gap-3 text-sm">
            {rows.map((m) => (
              <li
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3"
              >
                <div className="min-w-0">
                  <strong className="block truncate">{m.original_filename}</strong>
                  <span className="muted text-xs">
                    {tr(`${m.passage_count} passages`, `${m.passage_count} مقطع`)} ·{" "}
                    {tr(
                      `${m.linked_case_count} linked cases`,
                      `${m.linked_case_count} حالات مرتبطة`,
                    )}{" "}
                    ·{" "}
                    {new Date(m.created_at).toLocaleDateString(lang === "ar" ? "ar" : "en-GB", {
                      dateStyle: "medium",
                    })}
                  </span>
                </div>
                <button
                  type="button"
                  className="outlined-button"
                  disabled={generate.isPending || m.passage_count === 0}
                  onClick={() => generate.mutate(m.id)}
                >
                  <Sparkles size={14} />
                  {generate.isPending
                    ? tr("Generating…", "جارٍ التوليد…")
                    : tr("Generate AI Draft case", "توليد مسودة حالة")}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
