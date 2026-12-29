import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { suggestions, type Skills } from "@/lib/mouth/progress";
import { PRACTICE_TEETH, toothByFdi, type Both } from "@/lib/mouth/teeth";
import { ToothChart } from "./tooth-chart";

export function SkillMap({ skills }: { skills: Skills }) {
  const { tr } = useI18n();
  const say = (text: Both) => tr(text[0], text[1]);
  const [selected, setSelected] = useState<number | null>(null);
  const practised = Object.entries(skills.teeth);
  const supported = (fdi: number) => (PRACTICE_TEETH as readonly number[]).includes(fdi);
  const state = (fdi: number) => {
    const record = skills.teeth[fdi];
    if (!record)
      return supported(fdi)
        ? tr("not practised yet", "لم يُتدرّب عليه بعد")
        : tr("no exercise for this tooth yet", "لا يوجد تمرين لهذا السن بعد");
    return record.completions
      ? tr("completed", "مكتمل")
      : tr("tried, not completed", "جُرّب ولم يكتمل");
  };
  const seconds = (ms: number | null) =>
    ms === null ? "—" : tr(`${Math.round(ms / 1000)} s`, `${Math.round(ms / 1000)} ث`);
  return (
    <section className="card" aria-label={tr("Tooth skill map", "خريطة مهارات الأسنان")}>
      <h2 className="card-title">{tr("Tooth skill map", "خريطة مهارات الأسنان")}</h2>
      <p className="muted mt-1 text-sm">
        {tr(
          "Shows only what the mirror exercise records: attempts, completions and time. It is not a score or a judgement of clinical skill. Saved in this browser only; it does not sync to other devices or your account.",
          "تعرض فقط ما يسجّله تمرين المرآة: المحاولات والإكمال والوقت. ليست درجة ولا حكمًا على المهارة السريرية. محفوظة في هذا المتصفح فقط ولا تتزامن مع أجهزة أخرى أو حسابك.",
        )}
      </p>
      <div className="mt-3">
        <ToothChart
          selected={selected}
          onSelect={setSelected}
          note={state}
          tone={(fdi) =>
            skills.teeth[fdi]?.completions
              ? "border-primary bg-accent text-primary"
              : skills.teeth[fdi]
                ? "border-dashed border-primary bg-card"
                : supported(fdi)
                  ? "border-border bg-card"
                  : "border-border bg-muted opacity-60"
          }
        />
      </div>
      <p className="muted mt-2 text-xs">
        {tr(
          "Filled: completed. Dashed: tried. Plain: ready to practise. Faded: no exercise yet.",
          "ملوّن: مكتمل. متقطّع: جُرّب. عادي: جاهز للتدريب. باهت: لا تمرين بعد.",
        )}
      </p>
      {selected && (
        <p className="mt-2 text-sm font-medium" role="status">
          {selected} · {say(toothByFdi(selected).name)}: {state(selected)}
        </p>
      )}
      {practised.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="muted border-b border-border text-xs">
                {[
                  tr("Tooth", "السن"),
                  tr("Attempts", "المحاولات"),
                  tr("Completed", "المكتملة"),
                  tr("Last time", "آخر وقت"),
                  tr("Best time", "أفضل وقت"),
                ].map((head) => (
                  <th key={head} className="py-2 text-start font-semibold">
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {practised.map(([fdi, record]) => (
                <tr key={fdi} className="border-b border-border">
                  <td className="py-2">{fdi}</td>
                  <td>{record.attempts}</td>
                  <td>{record.completions}</td>
                  <td>{seconds(record.lastMs)}</td>
                  <td>{seconds(record.bestMs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <h3 className="mt-4 font-semibold">{tr("Suggested practice", "تدريب مقترح")}</h3>
      <ul className="mt-1 list-disc ps-5 text-sm">
        {suggestions(skills).map(([en, ar]) => (
          <li key={en}>{tr(en, ar)}</li>
        ))}
        {!suggestions(skills).length && (
          <li>
            {tr(
              "Both practice teeth are completed with no unfinished attempt. Repeat one whenever you like.",
              "اكتمل السنّان دون محاولات غير منتهية. أعد أحدهما متى شئت.",
            )}
          </li>
        )}
      </ul>
    </section>
  );
}
