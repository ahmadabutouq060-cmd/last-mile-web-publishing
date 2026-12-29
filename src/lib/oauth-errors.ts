/** The error code a sign-in redirect put in the query or fragment, if any. */
export function authRedirectError(search: string, hash: string): string | null {
  for (const part of [search, hash]) {
    const params = new URLSearchParams(part.replace(/^[?#]/, ""));
    const code = params.get("error_code") ?? params.get("error");
    if (code) return code;
  }
  return null;
}

/** Fixed wording only: text taken from the address bar is never shown or logged. */
export function authRedirectMessage(code: string, lang: "ar" | "en"): string {
  const ar = lang === "ar";
  if (code === "access_denied")
    return ar
      ? "تم إلغاء تسجيل الدخول أو رفضه. حاول مجددًا."
      : "Sign-in was cancelled or refused. Please try again.";
  if (code === "otp_expired")
    return ar
      ? "انتهت صلاحية الرابط أو سبق استخدامه. اطلب رابطًا جديدًا."
      : "That link has expired or was already used. Request a new one.";
  return ar
    ? "لم يكتمل تسجيل الدخول. حاول مجددًا، وتواصل مع مسؤول المنصة إذا استمرت المشكلة."
    : "Sign-in did not complete. Try again and contact your platform administrator if it continues.";
}
