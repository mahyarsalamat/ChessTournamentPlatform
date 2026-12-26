"use client";

import { CalendarClock, Info, LockKeyhole, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useToast } from "@/components/toast";
import { useSession } from "@/lib/auth/client";
import { Link, usePathname } from "@/lib/i18n/navigation";
import { cn } from "@/lib/utils";
import type { RegistrationState } from "@/modules/tournaments/audience";

type RegistrationActionProps = {
  state: RegistrationState;
  isFull: boolean;
  /** Already formatted in the active calendar, used for the not-open message. */
  opensOnLabel: string;
  variant?: "header" | "bar";
};

function StatusMessage({
  icon,
  title,
  description,
  compact,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  compact: boolean;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 items-start gap-2.5 rounded-lg border bg-background text-start",
        compact ? "px-3 py-2" : "max-w-md p-3",
      )}
    >
      <span className="mt-0.5 shrink-0 text-primary">{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-bold leading-6">{title}</span>
        <span className="block text-xs leading-5 text-muted-foreground">{description}</span>
      </span>
    </div>
  );
}

/**
 * Registration entry point for the tournament page. Logged-out visitors go to
 * login with `next` pointing back here; logged-in visitors get a placeholder
 * notice until the Step 4A registration dialog is wired in.
 */
export function RegistrationAction({ state, isFull, opensOnLabel, variant = "header" }: RegistrationActionProps) {
  const t = useTranslations("tournaments");
  const locale = useLocale();
  const pathname = usePathname();
  const { user } = useSession();
  const { toast } = useToast();
  const compact = variant === "bar";

  if (state === "not_open") {
    return (
      <StatusMessage
        icon={<CalendarClock size={19} aria-hidden />}
        title={t("registration.notOpenTitle")}
        description={t("registration.notOpenDescription", { date: opensOnLabel })}
        compact={compact}
      />
    );
  }

  if (state === "closed") {
    return (
      <StatusMessage
        icon={<LockKeyhole size={19} aria-hidden />}
        title={t("registration.closedTitle")}
        description={t("registration.closedDescription")}
        compact={compact}
      />
    );
  }

  if (isFull) {
    return (
      <StatusMessage
        icon={<Users size={19} aria-hidden />}
        title={t("registration.fullTitle")}
        description={t("registration.fullDescription")}
        compact={compact}
      />
    );
  }

  const buttonClass = cn(
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-highlight px-5 text-sm font-bold text-highlight-foreground hover:brightness-95",
    compact ? "w-full" : "shrink-0",
  );

  if (!user) {
    const target = `/${locale}${pathname}`;
    return (
      <Link href={`/login?next=${encodeURIComponent(target)}`} className={buttonClass}>
        {t("registration.register")}
      </Link>
    );
  }

  return (
    <button
      type="button"
      className={buttonClass}
      onClick={() =>
        toast({
          title: t("registration.placeholderTitle"),
          description: t("registration.placeholderDescription"),
          tone: "info",
        })
      }
    >
      <Info size={17} aria-hidden />
      {t("registration.register")}
    </button>
  );
}
