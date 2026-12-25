# Vercel deployment guide

This guide deploys the Step 0 app to Vercel with an external PostgreSQL database. The Vercel build runs `npm run build`; it does not run migrations or seed data.

1. **Push the committed project to GitHub.** Create an empty GitHub repository under your personal account (no README, license or `.gitignore`). From the project root, replace `OWNER/REPO` below. Skip `git remote add` if `origin` already points to that repository.

   ```bash
   git status --short
   git remote add origin https://github.com/OWNER/REPO.git
   git push -u origin HEAD
   ```

   This pushes the current branch (`master` in this checkout). Verify it is the GitHub default branch and select it as the Vercel production branch. Keep `.env` files and credentials out of Git.

2. **Create managed PostgreSQL.** In Neon, create a free project with PostgreSQL 16 near the Vercel function region. Choose **Connect** and select the same branch, database and role for both URLs. Toggle **Connection pooling** on, then off:

   - On → `DATABASE_URL` (pooled host containing `-pooler`).
   - Off → `DIRECT_URL` (direct host without `-pooler`).

   Keep the provider's SSL parameters. Append `&connection_limit=1` to the pooled URL if it already has a query string and no connection limit. Supabase is also supported: use the transaction pooler with `pgbouncer=true` for the app and the direct database URL for migrations (check IPv6 access from your machine).

3. **Import the GitHub project.** On Vercel Hobby choose **Add New → Project**, authorize GitHub and import the repository. Choose a unique project name, the repository root, Next.js and Node.js 24.x. Keep the install and output defaults and use `npm run build`. Never add migrations or seeding to these commands.

4. **Configure Production environment variables.** Expand **Environment Variables** during import, or use **Settings → Environment Variables** on an existing project. Replace the placeholders. Let the Blob integration supply its token in step 5. Use independent credentials and a separate database for previews.

   ```text
   DATABASE_URL=<pooled PostgreSQL connection string>
   DIRECT_URL=<direct PostgreSQL connection string>
   APP_URL=https://<project>.vercel.app
   NEXT_PUBLIC_DEMO=true
   NATIONAL_ID_KEY=<64 hexadecimal characters>
   SESSION_SECRET=<long random secret>
   PAYMENT_PROVIDER=zarinpal
   ZARINPAL_BASE_URL=https://sandbox.zarinpal.com
   ZARINPAL_MERCHANT_ID=<sandbox UUID>
   STORAGE_PROVIDER=vercel-blob
   BLOB_READ_WRITE_TOKEN=<token created in step 5>
   DEV_TEST_SECRET=<long random test secret>
   ```

   Generate the three random secrets locally with Node 24 in a private terminal. Save them securely; never paste them into chat or commit them.

   ```bash
   node -e "for (const k of ['NATIONAL_ID_KEY','SESSION_SECRET','DEV_TEST_SECRET']) console.log(k+'='+require('node:crypto').randomBytes(32).toString('hex'))"
   ```

   `ZARINPAL_MERCHANT_ID` is reserved for the later provider. You can leave it unset for Step 1. The probe generates a new UUID per request. Keep the sandbox base URL and use no production payment credentials.

5. **Connect Vercel Blob.** If the import requires **Deploy** to create the project, click it now. In **Storage → Create Database/Store → Blob**, create a store and connect it to the project for Production. Verify that the connection adds `BLOB_READ_WRITE_TOKEN` under that exact name. If needed, copy the store's read/write token into that variable manually. Blob uploads come in Step 3.

6. **Finish the first production deployment.** Click **Deploy** if still importing. Check the assigned production domain and correct `APP_URL` to match it exactly (HTTPS, no path). If any variables changed after deployment started, use **Deployments → Redeploy**. Wait for **Ready**. Future pushes to the production branch trigger deployments. The build generates Prisma Client and builds Next.js without touching the database.

7. **Migrate and seed from the developer machine.** Use the same commit, Node 24 and a fresh terminal. Run `npm ci` first (`npm.cmd ci` on Windows). Verify that the URLs both target the intended production database before applying changes. In PowerShell:

   ```powershell
   $env:DATABASE_URL = Read-Host 'Production pooled URL' -MaskInput
   $env:DIRECT_URL = Read-Host 'Production direct URL' -MaskInput
   npm.cmd run db:migrate
   if ($LASTEXITCODE -eq 0) {
     $env:DATABASE_URL = $env:DIRECT_URL
     npm.cmd run db:seed
   }
   Remove-Item Env:DATABASE_URL, Env:DIRECT_URL
   ```

   The PowerShell example requires PowerShell 7.1+. Alternatively, use Bash (including Git Bash on Windows):

   ```bash
   read -rsp 'Production pooled URL: ' DATABASE_URL; echo
   read -rsp 'Production direct URL: ' DIRECT_URL; echo
   export DATABASE_URL DIRECT_URL
   npm run db:migrate && DATABASE_URL="$DIRECT_URL" npm run db:seed
   unset DATABASE_URL DIRECT_URL
   ```

   `db:migrate` runs `prisma migrate deploy` using `DIRECT_URL`. The seed command uses the direct URL locally too. The current seed adds no rows. Keep the deployed application's `DATABASE_URL` pooled.

8. **Open the production site and run the smoke check.** In a signed-out browser, confirm valid HTTPS, Persian RTL at `/fa` and English LTR at `/en`. In Bash, substitute your domain:

   ```bash
   export BASE_URL='https://YOUR-PROJECT.vercel.app'
   bash scripts/smoke.sh
   ```

   Expect HTTP 200 on `/api/health`, `/fa` and `/en`, with `{"ok":true}` on health. A 503 means the function could not query PostgreSQL. Verify the pooled URL, SSL settings and deployment environment before continuing.

9. **Test ZarinPal from Vercel.** In the same Bash terminal, call the deployed route. It makes the sandbox POST from the Vercel function.

   ```bash
   read -rsp 'DEV_TEST_SECRET: ' DEV_TEST_SECRET; echo
   curl -sS --get --data-urlencode "secret=$DEV_TEST_SECRET" "$BASE_URL/api/dev/zarinpal-test"
   unset DEV_TEST_SECRET
   ```

   Expected: `{"httpStatus":200,"code":100,"authorityStartsWithS":true}`. **If `authorityStartsWithS` is false, stop and tell the project owner.** Share only the three response fields. No payment or callback is completed. Query strings can appear in access logs; keep the URL private. Remove `DEV_TEST_SECRET` and redeploy after testing to disable access. Step 7 removes the route.

10. **Check access from Iran.** With Wi-Fi and VPN off, open `/fa`, `/en` and `/api/health` over Iranian mobile data. Repeat on at least one other Iranian network, such as a different carrier or a home ISP. Record the carrier/ISP, time, HTTPS result, whether styles and fonts load, and any errors for each network.
