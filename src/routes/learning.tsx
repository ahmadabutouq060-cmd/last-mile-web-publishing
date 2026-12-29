import { createFileRoute } from "@tanstack/react-router";
import { privateHead } from "@/components/role-ui";
import { StudentHub } from "@/components/student-hub";

export const Route = createFileRoute("/learning")({
  component: () => (
    <StudentHub
      hub="/learning"
      intro={["Choose what you want to practise.", "اختر ما تريد التدرّب عليه."]}
    />
  ),
  head: privateHead("Learning & Practice", "Cases, virtual patients, assessments and study tools."),
});
