# Progress
- Rebranded the app as tchess via a shared SITE_NAME across UI, metadata, manifest, and messages.
- Simplified sign-up to phone or email plus username and password with no verification step; added REQUIRE_VERIFICATION guard.
- Added npm run admin:create using ADMIN_USERNAME and ADMIN_PASSWORD with Argon2id hashing and ADMIN role.
- Removed demo/placeholder copy, public guide and blog pages, and admin reset-demo UI; updated deployment docs.
