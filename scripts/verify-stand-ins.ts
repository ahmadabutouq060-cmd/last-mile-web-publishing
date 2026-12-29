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
  // The role's other screens, opened after its dashboard.
  screens: { name: string; path: string; shows: string[] }[];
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

const doctorDashboard: Reply<"getDoctorDashboard"> = {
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
};

const studentLearning: Reply<"getMyLearning"> = {
  doctors: ["Dana Doctor"],
  groups: [
    {
      id: "group-1",
      name: "Stand-in clinical group",
      description: "A made-up group",
      doctors: ["Dana Doctor"],
    },
  ],
  work: [
    {
      id: "assignment-1",
      kind: "assignment",
      title: "Stand-in assignment",
      instructions: "Interview the patient before Friday.",
      due_at: now,
      created_at: earlier,
      doctor: "Dana Doctor",
      caseId,
      caseTitle,
      caseTitleAr: "",
      done: false,
    },
  ],
  feedback: [
    {
      id: "feedback-1",
      body: "Stand-in feedback on your history taking",
      created_at: now,
      encounter_id: "encounter-1",
      doctor: "Dana Doctor",
    },
  ],
};

const studentDetail: Reply<"getStudentDetail"> = {
  student: {
    id: "stand-in-student",
    name: "Sam Student",
    email: "student@stand-in.invalid",
    academic_year: "4",
  },
  summary: {
    completedCount: 1,
    averageScore: 55,
    bestScore: 55,
    totalXp: 100,
    level: { level: 2, title: "Learner", title_ar: "متعلّم", minXp: 100 },
    improvementCount: 0,
  },
  encounters: [
    {
      id: "encounter-1",
      case_id: caseId,
      title: caseTitle,
      status: "Completed",
      mode: "Independent",
      attempt: 1,
      created_at: earlier,
      completed_at: now,
      score: 55,
      review: "Pending Review",
      rating: null,
      clinical_rating: null,
    },
  ],
  feedback: [
    {
      id: "feedback-1",
      body: "Stand-in feedback on your history taking",
      created_at: now,
      encounter_id: "encounter-1",
      mine: true,
    },
  ],
};

const universities: Reply<"listUniversities"> = [
  {
    id: universityId,
    name: "Stand-in University",
    join_code: "STANDIN1",
    created_at: earlier,
    members: 3,
    cases: 1,
  },
];

const auditEntry = {
  id: "audit-1",
  actor_id: "stand-in-super_admin",
  actor: "Ada Admin",
  action: "role.granted",
  target_label: "doctor@stand-in.invalid",
  notes: "Stand-in audit note",
  created_at: now,
};

// A doctor's account, so that the doctor-only parts of the screen are shown too.
const userDetail: Reply<"getUserDetail"> = {
  profile: {
    id: "stand-in-doctor",
    email: "doctor@stand-in.invalid",
    display_name: "Dana Doctor",
    status: "active",
    status_reason: "",
    status_changed_at: null,
    university_id: universityId,
    university: "Stand-in University",
    academic_year: "",
    created_at: earlier,
    last_login_at: now,
  },
  self: false,
  roles: ["doctor"],
  history: [
    {
      id: "history-1",
      role: "doctor",
      change: "granted",
      actor_id: "stand-in-super_admin",
      actor: "Ada Admin",
      source: "super admin",
      reason: "Stand-in role reason",
      created_at: earlier,
    },
  ],
  students: [{ id: "link-1", userId: "stand-in-student", name: "Sam Student", since: earlier }],
  doctors: [
    {
      id: "link-2",
      userId: "stand-in-supervisor",
      name: "Stand-in Supervisor",
      since: earlier,
      ended_at: now,
    },
  ],
  groups: [{ id: "group-1", name: "Stand-in clinical group", role: "doctor" }],
  activity: {
    encounters: 1,
    completed: 1,
    average: 55,
    latest: [{ id: "encounter-1", title: caseTitle, status: "Completed", created_at: earlier }],
  },
  cases: [{ id: caseId, title: caseTitle, status: "Published", updated_at: now }],
  logs: [auditEntry],
  settings: {
    specialties: "Endodontics",
    can_view_all_students: false,
    can_publish_cases: true,
    can_review_assessments: true,
  },
};

const person = (role: "student" | "doctor", name: string) => ({
  id: `stand-in-${role}`,
  name,
  email: `${role}@stand-in.invalid`,
  suspended: false,
  universityId,
});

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
      getMyLearning: studentLearning,
    },
    shows: ["Welcome back, Sam", caseTitle, "Stand-in daily challenge", helpQuestion],
    screens: [
      {
        name: "student learning",
        path: "/groups",
        shows: [
          "Stand-in clinical group",
          "Stand-in assignment",
          "Stand-in feedback on your history taking",
        ],
      },
      {
        name: "student learning hub",
        path: "/learning",
        shows: ["Choose what you want to practise.", "Clinical case library", "DENTBRIDGE VR"],
      },
      {
        name: "student personal hub",
        path: "/my-space",
        shows: ["My progress", "Achievements", "My profile"],
      },
      {
        name: "student 3D simulation",
        path: "/vr",
        shows: ["DENTBRIDGE VR", "Instrument tray", "Tooth chart (FDI)"],
      },
    ],
  },
  {
    role: "doctor",
    path: "/doctor",
    account: account("doctor", "Dana Doctor"),
    replies: {
      getDoctorDashboard: doctorDashboard,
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
      getStudentDetail: studentDetail,
    },
    shows: ["Welcome, Dana Doctor", caseTitle, `Sam Student · ${caseTitle}`, helpQuestion],
    screens: [
      {
        name: "doctor student list",
        path: "/doctor/students",
        shows: ["Sam Student", "Assigned to you"],
      },
      {
        name: "doctor student detail",
        path: "/doctor/students/stand-in-student",
        shows: ["Sam Student", caseTitle, "Stand-in feedback on your history taking"],
      },
    ],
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
      listUsers: {
        total: 1,
        pageSize: 25,
        users: [
          {
            id: "stand-in-student",
            display_name: "Sam Student",
            email: "student@stand-in.invalid",
            status: "active",
            university_id: universityId,
            university: "Stand-in University",
            created_at: earlier,
            last_login_at: now,
            roles: ["student"],
            self: false,
          },
        ],
      },
      listInvitations: [
        {
          id: "invitation-1",
          email: "invited@stand-in.invalid",
          role: "doctor",
          university_id: universityId,
          invited_by: "stand-in-super_admin",
          inviter: "Ada Admin",
          created_at: earlier,
          accepted_at: null,
          revoked_at: null,
          expires_at: now,
          email_sent_at: now,
          note: "",
          status: "pending",
        },
      ],
      getUserDetail: userDetail,
      listUniversities: universities,
      getAnalytics: {
        assessments: 2,
        reviewed: 1,
        specialties: [{ specialty: "Endodontics", average: 60, attempts: 2 }],
        bands: [{ band: "50–69", count: 2 }],
        caseStatuses: [{ status: "Published", count: 1 }],
        universities: [{ name: "Stand-in University", members: 3, cases: 1 }],
      },
      listDoctors: [
        {
          key: "stand-in-doctor",
          userId: "stand-in-doctor",
          invitationId: null,
          name: "Dana Doctor",
          email: "doctor@stand-in.invalid",
          status: "active",
          university: "Stand-in University",
          specialties: "Endodontics",
          last_login_at: now,
          since: earlier,
          emailSent: true,
          students: 1,
          cases: 1,
          awaiting: 0,
          published: 1,
        },
      ],
      getAssignmentBoard: {
        doctors: [person("doctor", "Dana Doctor")],
        students: [person("student", "Sam Student")],
        links: [
          {
            id: "link-1",
            doctor: person("doctor", "Dana Doctor"),
            student: person("student", "Sam Student"),
            since: earlier,
          },
        ],
      },
      listGroups: {
        universities: [{ id: universityId, name: "Stand-in University" }],
        groups: [
          {
            id: "group-1",
            name: "Stand-in clinical group",
            description: "A made-up group",
            university_id: universityId,
            university: "Stand-in University",
            created_at: earlier,
            archived_at: null,
            members: [{ userId: "stand-in-doctor", role: "doctor", name: "Dana Doctor" }],
          },
        ],
      },
      getDoctorDashboard: doctorDashboard,
      getAuditLog: {
        total: 1,
        pageSize: 40,
        entries: [{ ...auditEntry, target_type: "user", target_id: "stand-in-doctor" }],
      },
      getPlatformSettings: {
        student_signup_open: true,
        invitation_expiry_days: 14,
        updated_at: now,
      },
    },
    shows: ["Platform overview", `case.published · ${caseTitle}`, "Platform activity"],
    screens: [
      { name: "admin users", path: "/admin/users", shows: ["student@stand-in.invalid"] },
      {
        name: "admin invitations",
        path: "/admin/users?tab=invitations",
        shows: ["invited@stand-in.invalid"],
      },
      {
        name: "admin account detail",
        path: "/admin/users/stand-in-doctor",
        shows: ["Doctor permissions", "Stand-in role reason", "Stand-in Supervisor"],
      },
      {
        name: "admin analytics",
        path: "/admin/analytics",
        shows: ["Score distribution", "Stand-in University"],
      },
      { name: "admin doctors", path: "/admin/doctors", shows: ["doctor@stand-in.invalid"] },
      { name: "admin students", path: "/admin/students", shows: ["student@stand-in.invalid"] },
      { name: "admin universities", path: "/admin/universities", shows: ["STANDIN1"] },
      { name: "admin clinical groups", path: "/admin/groups", shows: ["Stand-in clinical group"] },
      { name: "admin case approvals", path: "/admin/approvals", shows: [caseTitle] },
      { name: "admin audit log", path: "/admin/audit", shows: ["Stand-in audit note"] },
      { name: "admin settings", path: "/admin/settings", shows: ["Open student registration"] },
    ],
  },
];
