import { getLocale, getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { OrganizerProfileForm } from "@/components/panel/organizer-profile-form";
import { PanelDenied } from "@/components/panel/panel-states";
import { requireRole } from "@/lib/auth/guards";
import { PanelError } from "@/modules/panel/errors";
import { getMyOrganizerProfile } from "@/modules/panel/organizer-profile";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("panel");
  return { title: t("organizerProfile.title") };
}

export default async function OrganizerProfilePage() {
  const locale = await getLocale();
  const user = await requireRole("ORGANIZER", `/${locale}/panel/organizer/profile`);
  const t = await getTranslations("panel");

  let profile;
  try {
    profile = await getMyOrganizerProfile(user);
  } catch (error) {
    if (error instanceof PanelError && error.code === "organizerNotFound") return <PanelDenied />;
    throw error;
  }

  return (
    <div className="min-w-0 space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("organizerProfile.title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("organizerProfile.subtitle")}</p>
      </div>
      <OrganizerProfileForm
        initial={{
          nameFa: profile?.nameFa ?? user.username,
          nameEn: profile?.nameEn ?? "",
          bio: profile?.bio ?? "",
          contactPhone: profile?.contactPhone ?? "",
          contactTelegram: profile?.contactTelegram ?? "",
        }}
        logoFileId={profile?.logoFile?.id ?? null}
        publicHref={profile ? `/${locale}/organizers/${profile.slug}` : null}
      />
    </div>
  );
}
