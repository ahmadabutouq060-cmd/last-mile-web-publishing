import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useClinicalAuth } from "@/hooks/use-clinical-auth";
import { homeFor, meta } from "@/lib/clinical";
import { useI18n } from "@/lib/i18n";
import { authRedirectError, authRedirectMessage } from "@/lib/oauth-errors";
export const Route = createFileRoute("/auth/callback")({
  component: Callback,
  head: () => meta("Completing sign in", "Complete your verified sign-in to DENTBRIDGE."),
});
function Callback() {
  const { user, account, loading, accountError } = useClinicalAuth();
  const nav = useNavigate();
  const { tr, lang } = useI18n();
  const [failure, setFailure] = useState<string | null>(null);
  // Runs before the auth provider's effect creates the client, so the address is still intact.
  useEffect(() => {
    setFailure(authRedirectError(window.location.search, window.location.hash));
  }, []);
  useEffect(() => {
    if (user && account) void nav({ to: account.suspended ? "/login" : homeFor(account.roles) });
  }, [user, account, nav]);
  return (
    <div className="auth-layout">
      <div className="auth-card">
        <h1>{tr("Completing sign in", "إكمال تسجيل الدخول")}</h1>
        {failure && !user ? (
          <p role="alert" className="error-message">
            {authRedirectMessage(failure, lang)}
          </p>
        ) : (
          <p role="status">
            {accountError ??
              (loading || user
                ? tr("Verifying your session…", "جارٍ التحقق من جلستك…")
                : tr(
                    "Your email is verified. Sign in to continue.",
                    "تم التحقق من بريدك. سجّل الدخول للمتابعة.",
                  ))}
          </p>
        )}
        <Link to="/login" className="primary-button">
          {tr("Sign in", "تسجيل الدخول")}
        </Link>
      </div>
    </div>
  );
}
