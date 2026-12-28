import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { PageHeading } from "@/components/clinical-shell";
import { DataTable, RolePage, Section, privateHead, useAct, useDates } from "@/components/role-ui";
import { listUniversities, saveUniversity } from "@/lib/dentbridge.functions";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/admin/universities")({
  component: Page,
  head: privateHead("Universities", "Create and rename the universities that use DENTBRIDGE."),
});

function Page() {
  const { tr } = useI18n();
  return (
    <RolePage title={tr("Universities", "الجامعات")} need="super_admin">
      <Universities />
    </RolePage>
  );
}

function Universities() {
  const { tr } = useI18n();
  const { date } = useDates();
  const load = useServerFn(listUniversities);
  const { data } = useSuspenseQuery({ queryKey: ["sa", "universities"], queryFn: () => load() });
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const save = useAct(useServerFn(saveUniversity), [["sa"], ["account"]], () => {
    setName("");
    setEditing(null);
  });
  return (
    <>
      <PageHeading
        eyebrow={tr("UNIVERSITIES", "الجامعات")}
        title={tr("Universities", "الجامعات")}
        description={tr(
          "Cases, attempts and results are kept separate for each university. Students join with the university code.",
          "الحالات والمحاولات والنتائج محفوظة بشكل منفصل لكل جامعة. ينضم الطلاب برمز الجامعة.",
        )}
      />
      <DataTable
        head={[
          tr("University", "الجامعة"),
          tr("Student join code", "رمز انضمام الطلاب"),
          tr("Members", "الأعضاء"),
          tr("Cases", "الحالات"),
          tr("Created", "أُنشئت"),
          "",
        ]}
        min={760}
      >
        {data.map((u) => (
          <tr key={u.id}>
            <td className="font-semibold">
              {editing?.id === u.id ? (
                <input
                  aria-label={tr("University name", "اسم الجامعة")}
                  className="w-full rounded-md border border-input bg-background px-3 py-2"
                  value={editing.name}
                  onChange={(e) => setEditing({ id: u.id, name: e.target.value })}
                  maxLength={120}
                />
              ) : (
                u.name
              )}
            </td>
            <td>
              <div className="flex items-center gap-2">
                <code dir="ltr" className="font-bold tracking-widest text-primary">
                  {u.join_code}
                </code>
                <button
                  type="button"
                  className="text-button"
                  aria-label={tr(`Copy join code for ${u.name}`, `نسخ رمز انضمام ${u.name}`)}
                  title={tr("Copy", "نسخ")}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(u.join_code);
                      toast.success(tr("Copied.", "تم النسخ."));
                    } catch {
                      toast.error(tr("Could not copy the code.", "تعذّر نسخ الرمز."));
                    }
                  }}
                >
                  <Copy size={15} aria-hidden="true" />
                </button>
              </div>
            </td>
            <td>{u.members}</td>
            <td>{u.cases}</td>
            <td>{date(u.created_at)}</td>
            <td className="text-end">
              {editing?.id === u.id ? (
                <button
                  className="text-button ms-auto"
                  disabled={save.isPending || editing.name.trim().length < 2}
                  onClick={() => save.mutate({ id: u.id, name: editing.name.trim() })}
                >
                  {tr("Save", "حفظ")}
                </button>
              ) : (
                <button
                  className="text-button ms-auto"
                  onClick={() => setEditing({ id: u.id, name: u.name })}
                >
                  {tr("Rename", "إعادة تسمية")}
                </button>
              )}
            </td>
          </tr>
        ))}
      </DataTable>
      <div className="mt-6">
        <Section title={tr("Add a university", "إضافة جامعة")}>
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              save.mutate({ id: null, name });
            }}
          >
            <div className="field min-w-0 flex-1">
              <label htmlFor="new-uni">{tr("University name", "اسم الجامعة")}</label>
              <input
                id="new-uni"
                value={name}
                onChange={(e) => setName(e.target.value)}
                minLength={2}
                maxLength={120}
                required
              />
            </div>
            <button className="primary-button" disabled={save.isPending}>
              {tr("Add", "إضافة")}
            </button>
          </form>
        </Section>
      </div>
    </>
  );
}
