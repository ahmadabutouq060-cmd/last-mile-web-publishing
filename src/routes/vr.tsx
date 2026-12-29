import { createFileRoute } from "@tanstack/react-router";
import { PageHeading } from "@/components/clinical-shell";
import { RolePage, privateHead } from "@/components/role-ui";
import { DentbridgeVr } from "@/components/vr/dentbridge-vr";
import { useClinicalAuth } from "@/hooks/use-clinical-auth";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/vr")({
  component: Page,
  head: privateHead("DENTBRIDGE VR", "Interactive 3D dental simulation: explore a molar."),
});

function Page() {
  const { tr } = useI18n();
  const { user } = useClinicalAuth();
  return (
    <RolePage title="DENTBRIDGE VR">
      <PageHeading
        eyebrow={tr("3D SIMULATION", "محاكاة ثلاثية الأبعاد")}
        title="DENTBRIDGE VR"
        description={tr(
          "Explore a molar, remove a simulated cavity and check what you learned.",
          "استكشف الضرس، وأزل تسوسًا محاكى، واختبر ما تعلّمته.",
        )}
      />
      {user && <DentbridgeVr key={user.id} owner={user.id} />}
    </RolePage>
  );
}
