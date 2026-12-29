import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { PageHeading } from "@/components/clinical-shell";
import { RolePage } from "@/components/role-ui";
import { useI18n } from "@/lib/i18n";
import { STUDENT_SECTIONS, type StudentSection } from "@/lib/student-sections";

export function StudentHub({
  hub,
  intro,
}: {
  hub: StudentSection["hub"];
  intro: [string, string];
}) {
  const { tr } = useI18n();
  const section = STUDENT_SECTIONS.find((s) => s.hub === hub)!;
  const title = tr(...section.title);
  return (
    <RolePage title={title}>
      <PageHeading title={title} description={tr(...intro)} />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {section.pages.map((page) => (
          <li key={page.path} className="min-w-0">
            <Link
              {...page.link}
              className="card flex h-full items-start gap-4 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
            >
              <span className="round-icon !m-0 shrink-0">
                <page.icon />
              </span>
              <span className="min-w-0 flex-1">
                <strong className="block">{tr(...page.title)}</strong>
                <span className="muted mt-1 block text-sm">{tr(...page.about)}</span>
              </span>
              <ChevronRight size={17} className="flip-rtl shrink-0 text-primary" />
            </Link>
          </li>
        ))}
      </ul>
    </RolePage>
  );
}
