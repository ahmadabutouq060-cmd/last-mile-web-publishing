import type { AssessmentReport } from "./clinical";

type AttemptReport = { case_version: number; report: AssessmentReport; examinations: string[] };
const round1 = (n: number) => Math.round(n * 10) / 10;

export function diffAttemptReports(left: AttemptReport, right: AttemptReport) {
  const leftExams = new Set(left.examinations);
  const rightExams = new Set(right.examinations);
  const rightCategories = new Map(
    right.report.categories.map((category) => [category.key, category]),
  );
  return {
    totalDelta: round1(right.report.total - left.report.total),
    versionChanged: left.case_version !== right.case_version,
    categories: left.report.categories.map((before) => {
      const after = rightCategories.get(before.key);
      const beforeItems = new Map(before.items.map((item) => [item.id, item]));
      const improved: string[] = [];
      const regressed: string[] = [];
      const unchanged: string[] = [];
      for (const item of after?.items ?? []) {
        const prior = beforeItems.get(item.id);
        if (prior && prior.verdict !== "met" && item.verdict === "met") improved.push(item.text);
        else if (prior?.verdict === "met" && item.verdict !== "met") regressed.push(item.text);
        else unchanged.push(item.text);
      }
      return {
        key: before.key,
        category: before.category,
        leftScore: before.score,
        rightScore: after?.score ?? 0,
        maximum: after?.maximum ?? before.maximum,
        delta: round1((after?.score ?? 0) - before.score),
        items: { improved, regressed, unchanged },
      };
    }),
    addedExams: [...rightExams].filter((exam) => !leftExams.has(exam)),
    removedExams: [...leftExams].filter((exam) => !rightExams.has(exam)),
    coverage: [
      ...new Set([...Object.keys(left.report.coverage), ...Object.keys(right.report.coverage)]),
    ].map((category) => ({
      category,
      leftCovered: left.report.coverage[category]?.covered ?? 0,
      leftTotal: left.report.coverage[category]?.total ?? 0,
      rightCovered: right.report.coverage[category]?.covered ?? 0,
      rightTotal: right.report.coverage[category]?.total ?? 0,
    })),
  };
}
