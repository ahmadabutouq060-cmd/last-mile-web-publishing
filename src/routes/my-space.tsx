import { createFileRoute } from "@tanstack/react-router";
import { privateHead } from "@/components/role-ui";
import { StudentHub } from "@/components/student-hub";

export const Route = createFileRoute("/my-space")({
  component: () => (
    <StudentHub
      hub="/my-space"
      intro={[
        "Your progress, groups and account in one place.",
        "تقدّمك ومجموعاتك وحسابك في مكان واحد.",
      ]}
    />
  ),
  head: privateHead("My Space", "Your progress, achievements, groups and profile."),
});
