import { supabaseAdmin as admin } from "@/integrations/supabase/client.server";
import { canonicalAppOrigin } from "@/lib/app-url.server";

export type InvitationEmailResult = {
  sent: boolean;
  reason: "" | "not_published" | "has_account" | "unavailable";
};

/**
 * Emails the invited person a link to create their account. The role itself is never in the
 * link: it is applied on the server once they sign in with the invited address.
 */
export async function sendInvitationEmail(email: string): Promise<InvitationEmailResult> {
  try {
    let requestUrl: string | undefined;
    if (!process.env["APP_URL"]?.trim()) {
      const { getRequest } = await import("@tanstack/react-start/server");
      requestUrl = getRequest().url;
    }
    const origin = canonicalAppOrigin(
      process.env["APP_URL"],
      requestUrl,
      process.env["NODE_ENV"] === "development",
    );
    const result = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${origin}/reset-password`,
    });
    if (result.error) {
      if (result.error.code === "email_exists" || result.error.code === "user_already_exists")
        return { sent: false, reason: "has_account" };
      throw result.error;
    }
    return { sent: true, reason: "" };
  } catch (error) {
    console.error("[invitation] email unavailable", error instanceof Error ? error.message : error);
    return { sent: false, reason: "unavailable" };
  }
}
