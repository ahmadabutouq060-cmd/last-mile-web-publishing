import { supabaseAdmin as admin } from "@/integrations/supabase/client.server";
import type { Database, Json } from "@/integrations/supabase/types";

export type Role = Database["public"]["Enums"]["app_role"];
export const PRIVILEGED: readonly Role[] = ["doctor", "admin", "super_admin"];

type AuditEntry = {
  actor: string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  targetLabel?: string;
  notes?: string;
  details?: Json;
};
/** Records a sensitive action. The log is written with server credentials only; nobody can edit it from the app. */
export async function audit(e: AuditEntry) {
  const { error } = await admin.from("audit_logs").insert({
    actor_id: e.actor,
    action: e.action,
    target_type: e.targetType ?? "",
    target_id: e.targetId ?? "",
    target_label: e.targetLabel ?? "",
    notes: e.notes ?? "",
    details: e.details ?? {},
  });
  if (error) console.error("[audit] could not record", e.action, error.message);
}

/** Grants a role and records it. A privileged role replaces the automatic student role. */
export async function grantRole(
  userId: string,
  role: Role,
  actor: string | null,
  source: string,
  reason: string,
) {
  const added = await admin
    .from("user_roles")
    .upsert({ user_id: userId, role }, { onConflict: "user_id,role", ignoreDuplicates: true })
    .select("id");
  if (added.error) throw new Error("Could not assign the role.");
  if (added.data.length)
    await admin
      .from("role_history")
      .insert({ user_id: userId, role, change: "granted", actor_id: actor, source, reason });
  if (role !== "student") {
    const removed = await admin
      .from("user_roles")
      .delete()
      .eq("user_id", userId)
      .eq("role", "student")
      .select("id");
    if (removed.data?.length)
      await admin.from("role_history").insert({
        user_id: userId,
        role: "student",
        change: "revoked",
        actor_id: actor,
        source,
        reason: `Replaced by ${role}`,
      });
  }
  if (role === "doctor")
    await admin
      .from("doctor_settings")
      .upsert({ doctor_id: userId }, { onConflict: "doctor_id", ignoreDuplicates: true });
  return added.data.length > 0;
}

/** Removes a role and records it. Someone left with no role becomes a student again. */
export async function revokeRole(
  userId: string,
  role: Role,
  actor: string | null,
  source: string,
  reason: string,
) {
  const removed = await admin
    .from("user_roles")
    .delete()
    .eq("user_id", userId)
    .eq("role", role)
    .select("id");
  if (removed.error) throw new Error("Could not remove the role.");
  if (removed.data.length)
    await admin
      .from("role_history")
      .insert({ user_id: userId, role, change: "revoked", actor_id: actor, source, reason });
  const { count } = await admin
    .from("user_roles")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);
  if (!count) await grantRole(userId, "student", actor, source, "No other role left");
  return removed.data.length > 0;
}

export type ProvisionState = "active" | "suspended" | "closed";
type SessionUser = {
  id: string;
  email?: string | null | undefined;
  name?: string | null | undefined;
};

/**
 * Allows exactly one verified, owner-designated account to bootstrap the first Super Admin.
 * The configured address is server-only; bootstrap is closed permanently after the first grant.
 */
async function canBootstrapInitialSuperAdmin(userId: string, email: string) {
  const configuredEmail = process.env["INITIAL_SUPER_ADMIN_EMAIL"]?.trim().toLowerCase();
  if (!configuredEmail || email !== configuredEmail) return false;

  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error) throw new Error("Could not verify the initial administrator identity.");
  const authUser = data.user;
  if (!authUser?.email_confirmed_at || authUser.email?.trim().toLowerCase() !== configuredEmail)
    return false;

  const [existingAdmin, priorBootstrap] = await Promise.all([
    admin.from("user_roles").select("user_id").eq("role", "super_admin").limit(1).maybeSingle(),
    admin
      .from("role_history")
      .select("id")
      .eq("role", "super_admin")
      .eq("source", "initial-owner-bootstrap")
      .limit(1)
      .maybeSingle(),
  ]);
  if (existingAdmin.error || priorBootstrap.error)
    throw new Error("Could not verify initial administrator setup.");
  return !existingAdmin.data && !priorBootstrap.data;
}

/**
 * Makes sure the signed-in person has a profile, starts every new account as a student and applies
 * open invitations addressed to the email they proved at sign-in. Safe to run on every sign-in.
 */
export async function provisionAccount(
  user: SessionUser,
  opts: { signIn: boolean },
): Promise<ProvisionState> {
  const email = (user.email ?? "").trim().toLowerCase();
  const now = new Date().toISOString();
  const openInvites = async () => {
    if (!email) return [];
    const { data, error } = await admin.rpc("valid_role_invitations", { address: email });
    if (error) throw new Error("Could not read invitations.");
    return data ?? [];
  };
  let { data: profile } = await admin
    .from("profiles")
    .select("id,email,status,university_id")
    .eq("id", user.id)
    .maybeSingle();
  let invites: Awaited<ReturnType<typeof openInvites>> | null = null;
  let bootstrapChecked = false;
  let bootstrapCandidate = false;
  if (!profile) {
    invites = await openInvites();
    if (!invites.length) {
      bootstrapCandidate = await canBootstrapInitialSuperAdmin(user.id, email);
      bootstrapChecked = true;
      if (!bootstrapCandidate) {
        const { data: settings, error: settingsError } = await admin
          .from("platform_settings")
          .select("student_signup_open")
          .maybeSingle();
        if (settingsError || !settings || !settings.student_signup_open) return "closed";
      }
    }
    const created = await admin
      .from("profiles")
      .upsert(
        { id: user.id, email, display_name: (user.name ?? "").slice(0, 100) },
        { onConflict: "id", ignoreDuplicates: true },
      );
    if (created.error) throw new Error("Could not create the profile.");
    const again = await admin
      .from("profiles")
      .select("id,email,status,university_id")
      .eq("id", user.id)
      .single();
    if (again.error) throw new Error("Could not create the profile.");
    profile = again.data;
    if (!bootstrapCandidate) {
      await grantRole(user.id, "student", null, "registration", "Public registration");
      await audit({
        actor: user.id,
        action: "account.registered",
        targetType: "user",
        targetId: user.id,
        targetLabel: email,
      });
    }
  }
  if (profile.status === "suspended") return "suspended";
  if (email && profile.email !== email)
    await admin.from("profiles").update({ email }).eq("id", user.id);
  if (!bootstrapChecked) bootstrapCandidate = await canBootstrapInitialSuperAdmin(user.id, email);
  if (bootstrapCandidate) {
    const granted = await grantRole(
      user.id,
      "super_admin",
      null,
      "initial-owner-bootstrap",
      "Initial Super Admin bootstrap for the owner-designated verified email",
    );
    if (granted)
      await audit({
        actor: null,
        action: "role.initial_super_admin_bootstrapped",
        targetType: "user",
        targetId: user.id,
        targetLabel: email,
      });
    if (granted) return "active";
  }
  for (const inv of invites ?? (await openInvites())) {
    if (profile.university_id && inv.university_id && profile.university_id !== inv.university_id)
      continue;
    // The transaction rechecks and locks the issuer, recipient and invitation before granting.
    const { data: accepted, error } = await admin.rpc("accept_role_invitation", {
      invitation_id: inv.id,
      recipient_id: user.id,
    });
    if (error) throw new Error("Could not accept the invitation. Please try again.");
    if (accepted && !profile.university_id && inv.university_id) {
      profile = { ...profile, university_id: inv.university_id };
    }
  }
  if (opts.signIn) await admin.from("profiles").update({ last_login_at: now }).eq("id", user.id);
  return "active";
}
