import { cookies } from "next/headers";
import { getLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { SignupStartForm } from "@/components/auth/signup-start-form";
import { getCurrentUser } from "@/lib/auth/session";
import { SIGNUP_COOKIE, verifySignupCookieToken } from "@/modules/auth/signup-cookie";

type SignupPageProps = {
  searchParams: Promise<{ change?: string | string[]; expired?: string | string[] }>;
};

function hasPendingStep1(token: string | undefined): boolean {
  try {
    return verifySignupCookieToken(token) !== null;
  } catch {
    return false;
  }
}

export default async function SignupPage({ searchParams }: SignupPageProps) {
  const params = await searchParams;
  const locale = await getLocale();
  const user = await getCurrentUser();
  if (user) redirect(`/${locale}/profile`);

  const changing = params.change === "1";
  const cookieStore = await cookies();
  if (!changing && hasPendingStep1(cookieStore.get(SIGNUP_COOKIE)?.value)) {
    redirect(`/${locale}/signup/account`);
  }

  return (
    <SignupStartForm
      key={params.change === "1" ? "change" : "start"}
      locale={locale}
      expired={params.expired === "1"}
    />
  );
}
