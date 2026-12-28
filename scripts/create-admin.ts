import { prisma } from "../src/lib/db.ts";
import { hashPassword } from "../src/modules/auth/password-hash.ts";
import { isValidUsername, normalizeUsername } from "../src/modules/auth/username.ts";

const MIN_ADMIN_PASSWORD_LENGTH = 10;

function readAdminCredentials(env: NodeJS.ProcessEnv = process.env): { username: string; password: string } {
  const rawUsername = env.ADMIN_USERNAME?.trim() ?? "";
  const password = env.ADMIN_PASSWORD ?? "";

  if (!rawUsername) {
    throw new Error("ADMIN_USERNAME is missing. Set ADMIN_USERNAME before running npm run admin:create.");
  }
  if (!password) {
    throw new Error("ADMIN_PASSWORD is missing. Set ADMIN_PASSWORD (at least 10 characters) before running npm run admin:create.");
  }
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    throw new Error(`ADMIN_PASSWORD must be at least ${MIN_ADMIN_PASSWORD_LENGTH} characters long.`);
  }

  const username = normalizeUsername(rawUsername);
  if (!isValidUsername(username)) {
    throw new Error("ADMIN_USERNAME must be 3 to 20 characters using English letters, numbers, _ or .");
  }
  return { username, password };
}

async function main(): Promise<void> {
  const { username, password } = readAdminCredentials();
  const passwordHash = await hashPassword(password);
  const existing = await prisma.user.findUnique({ where: { username }, select: { id: true } });

  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: { passwordHash, role: "ADMIN" },
    });
    console.log(`Updated admin account "${username}".`);
    return;
  }

  await prisma.user.create({
    data: { username, passwordHash, role: "ADMIN" },
  });
  console.log(`Created admin account "${username}".`);
}

main()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Admin account setup failed: ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
