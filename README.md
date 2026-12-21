# Boudreaux Family Reunion

Next.js on Vercel with Neon Postgres. Use Node 24 and npm ci. For local development copy .env.example to .env.local, fill in the values and run npm run dev. Check with npm run lint and npm run build.

## Vercel rollout

Set these server-only environment variables before deploying. Use separate secrets and databases for preview and production.

- DATABASE_URL — keep the existing pooled Neon connection. For an existing deployment with migrations 002–004, run db/migrations/005_household.sql before rollout. For an empty database run db/schema.sql once.
- FAMILY_PASSCODE — use a memorable random phrase of at least 8 characters. Share it only with invitees. Everyone with it can see the family tree and aggregate results.
- ORGANIZER_PASSCODE — use a separate random code of at least 16 characters. Enter it on the same screen to open organizer results, contacts, recovery links and tree import.
- SESSION_SECRET — generate independently with openssl rand -base64 32. Keep the same value across deployments for links to survive.

Avoid leading and trailing spaces. Deploy and test with a household, then sign out and check the organizer view. The app no longer uses NEON_AUTH_BASE_URL, NEON_AUTH_COOKIE_SECRET or ADMIN_EMAILS. Retire the old authentication service after verifying the rollout and checking for other users of that service.

## Returning households

Entering a code creates a fresh session. Use the private link after saving to edit from another browser or after signing out. For previous email-based ballots and lost links, verify the household independently and copy its link from the organizer household list. Send it privately. Anyone holding the link can read and edit that response, including contact details, and access the family tree. Links never grant organizer privileges.

Family sessions last 30 days and organizer sessions last 8 hours. Links last one year from issue. Issuing another link or changing a passcode does not revoke existing links or sessions. To invalidate all of them, rotate SESSION_SECRET and redeploy. Restrict old deployments too. Sign out on shared devices.

The app limits failed passcode bursts per server instance. For distributed protection configure Vercel Firewall rate limiting for POST requests to the home page.

## Household responses and organizer review

Back up the Neon branch before applying migration 005. It adds nullable household and review fields and allows zero attendees. Older responses remain readable and have no sharing permissions until edited. Use npm test to check family links, attendance rules, legacy conversion and contact permissions.

The family passcode grants access to names and relationships. Living and deceased relatives can be recorded without attending. A relative added to one saved response becomes searchable by other households. Only explicit matches link identities. New entries and proposed corrections stay in the responses. They do not overwrite GEDCOM imports. The visual chart shows confirmed parent, child and spouse links that connect to the main tree. Check the household relationship lists for uncertain links, extended relationships and unplaced branches.

Use the organizer passcode to open /organizer. Check the review queue for uncertain relationships and possible duplicates before using attendance totals. Counts include everyone marked attending on each ballot. Review flags do not merge or remove entries. Ask households to correct duplicates with their private links. A new submission reopens review.

The family directory and email CSVs use independent consent choices. Keep attendance and genealogy files private. The genealogy worksheet uses person IDs and relationship targets for manual reconciliation. It does not publish to Ancestry or FamilySearch. Repeat IDs represent the same selected person across households. The app does not send bulk email.
