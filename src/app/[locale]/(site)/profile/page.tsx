import { getLocale } from "next-intl/server";
import { ProfileClient } from "@/components/profile/profile-client";
import { tehranDateIso } from "@/lib/age";
import { requireUser } from "@/lib/auth/guards";
import { getCalendar } from "@/lib/calendar";
import { getProvinceOptions } from "@/modules/profiles/queries";
import { getOwnerProfile } from "@/modules/profiles/service";

type ProfilePageProps = {
  searchParams: Promise<{ welcome?: string | string[] }>;
};

export default async function ProfilePage({ searchParams }: ProfilePageProps) {
  const user = await requireUser();
  const locale = await getLocale();
  const params = await searchParams;
  const [profile, provinces, calendar] = await Promise.all([
    getOwnerProfile(user.id),
    getProvinceOptions(),
    getCalendar(locale),
  ]);

  return (
    <ProfileClient
      username={user.username}
      initialProfile={profile}
      provinces={provinces}
      calendar={calendar}
      locale={locale}
      today={tehranDateIso()}
      welcome={params.welcome === "1"}
    />
  );
}
