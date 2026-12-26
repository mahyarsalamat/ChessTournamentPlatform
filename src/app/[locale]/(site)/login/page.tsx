import { getLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { getCurrentUser } from "@/lib/auth/session";
import { resolveNextPath, safeNextPath } from "@/lib/redirect";

type LoginPageProps = {
  searchParams: Promise<{ next?: string | string[] }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? safeNextPath(params.next) : null;
  const locale = await getLocale();
  const user = await getCurrentUser();
  if (user) redirect(resolveNextPath(next, locale));
  return <LoginForm next={next ?? undefined} locale={locale} />;
}
