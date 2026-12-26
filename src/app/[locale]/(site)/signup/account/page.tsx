import { cookies } from "next/headers";
import { getLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { SignupAccountForm } from "@/components/auth/signup-account-form";
import { getCurrentUser } from "@/lib/auth/session";
import { SIGNUP_COOKIE, verifySignupCookieToken } from "@/modules/auth/signup-cookie";

function readContact(token: string | undefined) {
  try {
    return verifySignupCookieToken(token);
  } catch {
    return null;
  }
}

export default async function SignupAccountPage() {
  const locale = await getLocale();
  const user = await getCurrentUser();
  if (user) redirect(`/${locale}/profile`);

  const cookieStore = await cookies();
  const contact = readContact(cookieStore.get(SIGNUP_COOKIE)?.value);
  if (!contact) redirect(`/${locale}/signup?expired=1`);

  return <SignupAccountForm locale={locale} contact={{ method: contact.method, value: contact.value }} />;
}
