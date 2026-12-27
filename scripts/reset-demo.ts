import { resetDemoDataCore } from "../src/modules/admin/reset-demo.ts";

async function main(): Promise<void> {
  const startedAt = Date.now();
  const result = await resetDemoDataCore();
  console.log(
    `Demo data reset: ${result.users} users, ${result.tournaments} tournaments, ${result.prunedFiles} unreferenced files removed (${Date.now() - startedAt} ms).`,
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(
    message === "demoDisabled"
      ? "Demo reset failed: NEXT_PUBLIC_DEMO must be \"true\" to reset demo data."
      : `Demo reset failed: ${message}`,
  );
  process.exitCode = 1;
});
