// Made-up accounts and data for the signed-in screens opened by verify-replit-build.mjs.
// Each entry in `replies` is what the server function of that name would have returned.
// The type check compares each one with that function's return type, so it reports a reply
// that no longer matches.
import type * as serverFunctions from "../src/lib/dentbridge.functions";

type ServerFunctions = typeof serverFunctions;

// Every field must be filled in and every list needs a sample row: an empty list, or a
// missing optional field, would still match after the fields inside it had changed.
type Filled<T> = T extends readonly (infer Item)[]
  ? [Filled<Item>, ...Filled<Item>[]]
  : T extends object
    ? { [Key in keyof T]-?: Filled<T[Key]> }
    : T;

type Reply<Name extends keyof ServerFunctions> = Filled<Awaited<ReturnType<ServerFunctions[Name]>>>;

interface StandIn {
  role: "student" | "doctor" | "super_admin";
  path: string;
  account: Reply<"syncAccount">;
  replies: { [Name in keyof ServerFunctions]?: Reply<Name> };
  shows: string[];
}

const now = new Date().toISOString();
const earlier = new Date(Date.now() - 86_400_000).toISOString();
const universityId = "00000000-0000-4000-8000-000000000001";
const caseId = "00000000-0000-4000-8000-000000000002";
const caseTitle = "Stand-in toothache case";
const helpQuestion = "Stand-in question about the cold test";

function account(role: StandIn["role"], name: string): Reply<"syncAccount"> {
  const userId = `stand-in-${role}`;
  const email = `${role}@stand-in.invalid`;
  const isSuperAdmin = role === "super_admin";
  return {
    userId,
    email,
    suspended: false,
    profile: {
      id: userId,
      email,
      display_name: name,
      status: "active",
      academic_year: "",
      avatar_url: "",
      created_at: earlier,
      email_notifications: true,
      interests: "",
      large_text: false,
      last_login_at: now,
      learning_preferences: "",
      preferred_language: "en",
      reduced_motion: false,
      specialties: "",
      status_changed_at: null,
      status_reason: "",
      university: "",
      university_id: isSuperAdmin ? null : universityId,
    },
    roles: [role],
    isSuperAdmin,
    isAdmin: isSuperAdmin,
    isDoctor: isSuperAdmin || role === "doctor",
    university: isSuperAdmin ? null : { id: universityId, name: "Stand-in University" },
    permissions:
      role === "doctor"
        ? {
            specialties: "Endodontics",
            can_view_all_students: false,
            can_publish_cases: true,
            can_review_assessments: true,
          }
        : null,
  };
}

const helpRequest: Reply<"getMyHelpRequests">[number] = {
  id: "help-1",
  university_id: universityId,
  student_id: "stand-in-student",
  assigned_doctor_id: "stand-in-doctor",
  case_id: caseId,
  encounter_id: "encounter-1",
  status: "Answered",
  question: helpQuestion,
  created_at: now,
  updated_at: now,
  resolved_at: null,
  responses: [
    {
      id: "response-1",
      request_id: "help-1",
      author_id: "stand-in-doctor",
      body: "Stand-in guidance from the doctor",
      attachment_path: null,
      created_at: now,
    },
  ],
};

const attempt = (
  id: string,
  number: number,
  status: string,
  score: number | null,
): Reply<"getDashboard">["attempts"][number] => ({
  id,
  case_id: caseId,
  title: caseTitle,
  specialty: "Endodontics",
  status,
  mode: "Independent",
  language: "en",
  attempt: number,
  created_at: earlier,
  completed_at: score == null ? null : now,
  score,
  review: score == null ? null : "Pending Review",
  clinical_rating: null,
  communication_percent: score,
  reasoning_percent: score,
});

const studentDashboard: Reply<"getDashboard"> = {
  cases: [
    {
      id: caseId,
      title: caseTitle,
      title_ar: "",
      specialty: "Endodontics",
      difficulty: "Intermediate",
      topic: "Pulp",
      case_type: "Routine consultation",
      summary: "A made-up patient used only to check this screen.",
      summary_ar: "",
      estimated_minutes: 20,
      patient: {
        name: "Stand-in Patient",
        name_ar: "",
        age: 30,
        sex: "female",
        portrait: "",
        personality_type: "calm",
        chiefComplaint: "Toothache",
        chiefComplaint_ar: "",
      },
    },
  ],
  // Newest first. Two scored attempts make the progress chart appear.
  attempts: [
    attempt("encounter-3", 3, "Interview", null),
    attempt("encounter-2", 2, "Completed", 65),
    attempt("encounter-1", 1, "Completed", 55),
  ],
  skills: [{ key: "history", category: "History Taking", percent: 60, attempts: 2, low_count: 2 }],
  xp: {
    totalXp: 100,
    level: { level: 2, title: "Learner", title_ar: "متعلّم", minXp: 100 },
    nextLevel: { level: 3, title: "Developing", title_ar: "متطوّر", minXp: 250 },
    progressPercent: 0,
    xpToNext: 150,
    transactions: [
      {
        eventId: `xp:case_complete:${caseId}`,
        kind: "case_completion",
        encounterId: "encounter-1",
        caseId,
        caseTitle,
        xp: 100,
        occurredAt: now,
        reason: "Completed eligible clinical case",
      },
    ],
  },
  myClinicalCases: [
    {
      caseId,
      title: caseTitle,
      specialty: "Endodontics",
      completedAt: now,
      attemptCount: 3,
      latestScore: 65,
      bestScore: 65,
      communicationPercent: 65,
      reasoningPercent: 65,
      status: "Interview",
      review: "Pending Review",
      clinicalRating: null,
      latestEncounterId: "encounter-2",
      needsImprovement: true,
    },
  ],
  adaptive: {
    target: "Intermediate",
    weak: [{ key: "history", category: "History Taking", percent: 60, attempts: 2, low_count: 2 }],
    specialties: [{ specialty: "Endodontics", average: 60, attempts: 2 }],
    repeated: [{ kind: "history", key: "pain", label: "pain", count: 2, of: 2 }],
    recommended: [{ id: caseId, reason: "revisit" }],
  },
};

export const roles: StandIn[] = [
  {
    role: "student",
    path: "/dashboard",
    account: account("student", "Sam Student"),
    replies: {
      getDashboard: studentDashboard,
      getDailyChallenges: [
        {
          id: "challenge-1",
          title: "Stand-in daily challenge",
          title_ar: "",
          prompt: "Which test checks pulp vitality?",
          objective: "Vitality testing",
          university_id: universityId,
          scheduled_date: now,
          xp_reward: 10,
          status: "Published",
        },
      ],
      getMyChallengeAttempts: [
        {
          id: "challenge-attempt-1",
          challenge_id: "earlier-challenge",
          answer: "Cold test",
          is_correct: true,
          xp_awarded: 10,
          created_at: earlier,
        },
      ],
      getMyHelpRequests: [helpRequest],
    },
    shows: ["Welcome back, Sam", caseTitle, "Stand-in daily challenge", helpQuestion],
  },
  {
    role: "doctor",
    path: "/doctor",
    account: account("doctor", "Dana Doctor"),
    replies: {
      getDoctorDashboard: {
        cases: [
          {
            id: caseId,
            title: caseTitle,
            title_ar: "",
            specialty: "Endodontics",
            difficulty: "Intermediate",
            status: "Under Review",
            version: 1,
            ai_generated: false,
            updated_at: now,
            patientName: "Stand-in Patient",
            portrait: "",
            readiness: {
              ready: false,
              blockerCount: 1,
              blockers: ["Stand-in blocker"],
              missing: ["other"],
            },
          },
        ],
        assessments: [
          {
            id: "assessment-1",
            encounter_id: "encounter-1",
            status: "Pending Review",
            score: 55,
            original_score: 55,
            clinical_rating: null,
            created_at: now,
            title: caseTitle,
            attempt: 1,
            user_id: "stand-in-student",
            student: "Sam Student",
          },
        ],
        performance: [
          {
            student: "Sam Student",
            attempts: 1,
            total: 55,
            best: 55,
            latest: 55,
            latestAt: now,
            average: 55,
          },
        ],
      },
      getMyStudents: [
        {
          id: "stand-in-student",
          name: "Sam Student",
          email: "student@stand-in.invalid",
          academic_year: "4",
          suspended: false,
          assigned: true,
          attempts: 2,
          average: 60,
          best: 65,
          latest: 65,
          latestAt: now,
        },
      ],
      getSupervisorHelpQueue: [{ ...helpRequest, student_name: "Sam Student" }],
    },
    shows: ["Welcome, Dana Doctor", caseTitle, `Sam Student · ${caseTitle}`, helpQuestion],
  },
  {
    role: "super_admin",
    path: "/admin",
    account: account("super_admin", "Ada Admin"),
    replies: {
      getAdminHome: {
        students: 1,
        doctors: 1,
        admins: 1,
        cases: 1,
        published: 1,
        pendingReviews: 0,
        encounters: 3,
        completed: 2,
        pendingInvitations: 0,
        suspended: 0,
        recent: [
          {
            id: "audit-1",
            actor_id: "stand-in-doctor",
            action: "case.published",
            target_label: caseTitle,
            actor: "Dana Doctor",
            created_at: now,
            notes: "",
          },
        ],
        activity: [{ day: now.slice(0, 10), encounters: 3 }],
      },
    },
    shows: ["Platform overview", `case.published · ${caseTitle}`, "Platform activity"],
  },
];
