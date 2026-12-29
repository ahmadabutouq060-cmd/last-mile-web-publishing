// Made-up accounts and data for the signed-in screens opened by verify-replit-build.mjs.
// Each entry in `replies` is what the server function of that name would have returned.
const now = new Date().toISOString();
const earlier = new Date(Date.now() - 86_400_000).toISOString();
const universityId = "00000000-0000-4000-8000-000000000001";
const caseId = "00000000-0000-4000-8000-000000000002";
const caseTitle = "Stand-in toothache case";
const helpQuestion = "Stand-in question about the cold test";

function account(role, name) {
  const userId = `stand-in-${role}`;
  const email = `${role}@stand-in.invalid`;
  const isSuperAdmin = role === "super_admin";
  return {
    userId,
    email,
    suspended: false,
    profile: { id: userId, email, display_name: name, status: "active" },
    roles: [role],
    isSuperAdmin,
    isAdmin: isSuperAdmin,
    isDoctor: isSuperAdmin || role === "doctor",
    university: isSuperAdmin ? null : { id: universityId, name: "Stand-in University" },
    permissions: null,
  };
}

const helpRequest = {
  id: "help-1",
  case_id: caseId,
  encounter_id: "encounter-1",
  student_name: "Sam Student",
  status: "Answered",
  question: helpQuestion,
  created_at: now,
  responses: [{ id: "response-1", body: "Stand-in guidance from the doctor" }],
};

const attempt = (id, number, status, score) => ({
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

const studentDashboard = {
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
  adaptive: {
    target: "Intermediate",
    weak: [],
    specialties: [],
    repeated: [{ kind: "history", key: "pain", label: "pain", count: 2, of: 2 }],
    recommended: [{ id: caseId, reason: "revisit" }],
  },
};

export const roles = [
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
          scheduled_date: now,
          xp_reward: 10,
        },
      ],
      getMyChallengeAttempts: [],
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
            ai_generated: false,
            patientName: "Stand-in Patient",
            portrait: "",
          },
        ],
        assessments: [
          {
            id: "assessment-1",
            encounter_id: "encounter-1",
            status: "Pending Review",
            score: 55,
            clinical_rating: null,
            created_at: now,
            title: caseTitle,
            attempt: 1,
            student: "Sam Student",
          },
        ],
        performance: [],
      },
      getMyStudents: [{ id: "stand-in-student", name: "Sam Student" }],
      getSupervisorHelpQueue: [helpRequest],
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
