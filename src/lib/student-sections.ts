import { linkOptions, type LinkProps } from "@tanstack/react-router";
import {
  Award,
  BookOpen,
  Box,
  ClipboardCheck,
  History,
  MessageSquare,
  Sparkles,
  TrendingUp,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Both } from "@/lib/vr/content";

export type SectionPage = {
  path: string;
  link: LinkProps;
  title: Both;
  about: Both;
  icon: LucideIcon;
};
export type StudentSection = { hub: "/learning" | "/my-space"; title: Both; pages: SectionPage[] };

/** The student menu's two hubs. The hub cards, sidebar state and way back all come from here. */
export const STUDENT_SECTIONS: readonly StudentSection[] = [
  {
    hub: "/learning",
    title: ["Learning & Practice", "التعلّم والتدريب"],
    pages: [
      {
        path: "/cases",
        link: linkOptions({ to: "/cases" }),
        title: ["Clinical case library", "مكتبة الحالات السريرية"],
        about: ["Browse published cases and start one.", "تصفّح الحالات المنشورة وابدأ إحداها."],
        icon: BookOpen,
      },
      {
        path: "/patient",
        link: linkOptions({ to: "/patient" }),
        title: ["Virtual patient", "المريض الافتراضي"],
        about: [
          "Continue an interview or meet a new patient.",
          "تابع مقابلة أو قابل مريضًا جديدًا.",
        ],
        icon: MessageSquare,
      },
      {
        path: "/history",
        link: linkOptions({ to: "/history" }),
        title: ["My encounters", "مقابلاتي"],
        about: ["Return to your past attempts.", "ارجع إلى محاولاتك السابقة."],
        icon: History,
      },
      {
        path: "/assessments",
        link: linkOptions({ to: "/assessments" }),
        title: ["My assessments", "تقييماتي"],
        about: ["See your scores and feedback.", "اطّلع على درجاتك والملاحظات."],
        icon: ClipboardCheck,
      },
      {
        path: "/assistant",
        link: linkOptions({ to: "/assistant" }),
        title: ["AI study assistant", "مساعد الدراسة الذكي"],
        about: ["Ask study questions.", "اطرح أسئلتك الدراسية."],
        icon: Sparkles,
      },
      {
        path: "/vr",
        link: linkOptions({ to: "/vr" }),
        title: ["DENTBRIDGE VR", "DENTBRIDGE VR"],
        about: [
          "On-screen 3D molar and caries exercise. No headset.",
          "ضرس ثلاثي الأبعاد وتمرين تسوس على الشاشة، دون نظارة.",
        ],
        icon: Box,
      },
    ],
  },
  {
    hub: "/my-space",
    title: ["My Space", "مساحتي"],
    pages: [
      {
        path: "/progress",
        link: linkOptions({ to: "/progress" }),
        title: ["My progress", "تقدّمي"],
        about: ["Follow how your skills are developing.", "تابع تطوّر مهاراتك."],
        icon: TrendingUp,
      },
      {
        path: "/achievements",
        link: linkOptions({ to: "/achievements" }),
        title: ["Achievements", "الإنجازات"],
        about: ["Badges, experience points and rank.", "الأوسمة ونقاط الخبرة والرتبة."],
        icon: Award,
      },
      {
        path: "/groups",
        link: linkOptions({ to: "/groups" }),
        title: ["My groups", "مجموعاتي"],
        about: ["Your clinical groups and assignments.", "مجموعاتك السريرية وواجباتك."],
        icon: Users,
      },
      {
        path: "/profile",
        link: linkOptions({ to: "/profile" }),
        title: ["My profile", "ملفي الشخصي"],
        about: ["Your account details.", "بيانات حسابك."],
        icon: UserRound,
      },
    ],
  },
];

const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);

/** The section a page belongs to, including detail pages such as a case or an encounter. */
export function sectionFor(path: string): StudentSection | null {
  // An encounter is opened from a case, the virtual patient or the history list.
  if (under(path, "/encounters")) return STUDENT_SECTIONS[0]!;
  return (
    STUDENT_SECTIONS.find(
      (section) => under(path, section.hub) || section.pages.some((page) => under(path, page.path)),
    ) ?? null
  );
}
