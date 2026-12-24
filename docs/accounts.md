# Accounts and permissions

Warkah keeps accounts in the installation's PostgreSQL database. Each installation has its own members, sessions and recovery codes. The public edition works without signing in.

## Set up the owner

1. Follow [the self-hosting guide](self-hosting.md). Set a unique, random `WARKAH_STUDIO_PASSWORD` of at least 16 characters and start the web service.
2. Visit `/studio` and use the owner password. The first successful sign-in creates one protected administrator linked to the existing editorial byline. Later sign-ins use the same account.
3. Visit `/admin` to manage registration and member access. Give each contributor their own account. Keep the installation password private.

If the password is missing or too short, owner sign-in is disabled. Registered members keep their roles. To reset owner access, change the password in the installation environment and recreate the web service with `docker compose up -d --wait web`. This also invalidates every existing session. The owner has no email login or recovery code.

## Join and recover an account

Open `/account`, choose **Create account**, and supply a display name, email and a password of 12–256 characters. New members start as readers. Registration is open by default. Administrators can close registration without blocking existing members from signing in or recovering their accounts.

Save the single-use recovery code in a password manager when it appears. To reset a password, sign out, choose **Recover account** and enter the email, saved code and a new password. Warkah signs out all previous sessions, signs you in again and shows a replacement code. Store the replacement before leaving the page. A used code cannot be reused.

If you missed the code or lost it but still know your password, sign in and open **Replace recovery code** on `/account`. Enter your current password and choose **Generate new code**. This immediately invalidates the previous code. Your password and sessions remain unchanged.

Email addresses are case-insensitive sign-in identifiers. Warkah does not verify inbox ownership, send mail or offer email password resets. If you lose both your password and your recovery code, an administrator can disable the old account. A new account will have a different identity and will not inherit its drafts, saved articles or role. Confirm a contributor's identity separately before granting access.

## Profiles and roles

Edit your display name on `/account`. Names can appear on comments. Authors can also edit a public biography of up to 500 characters. The public author page appears with the first published story. Email addresses are available only to the account holder and administrators. Never put private details in a public profile.

| Role          | Access                                                                          |
| ------------- | ------------------------------------------------------------------------------- |
| Guest         | Read and search published stories.                                              |
| Reader        | Save stories, react, comment and report comments.                               |
| Writer        | Use reader features, write drafts and submit their own stories.                 |
| Editor        | Review other writers' work, manage publication decisions and moderate comments. |
| Administrator | Manage member access and publication settings in addition to editing.           |

In **Users** on `/admin`, find a member by name or email. Select a role or change **Disable account**, then choose **Save access**. An access change ends that member's active sessions. **Save access** is disabled until you change a setting. If someone else changed access while the form was open, check the refreshed values before trying again. Disabled members cannot sign in or use recovery until re-enabled. An administrator cannot change their own access or the owner's. Reducing a role does not remove an existing byline.

## Sessions and request limits

- A signed-in browser uses an HTTP-only, SameSite Strict cookie on `/api`. The server sets Secure for HTTPS requests. Sessions expire eight hours after sign-in and survive a web service restart. Expired sessions are rejected on lookup and removed during sign-in.
- PostgreSQL stores salted scrypt password hashes and digests of random recovery codes and session tokens. Protect backups as private account data.
- A write with a conflicting Origin or Fetch Metadata site header is rejected. Preserve the original Host and Origin and set X-Forwarded-Proto at the HTTPS proxy.
- Each web process counts writes per minute per directly connected IP. Sign-in, registration, recovery and recovery code replacement share a limit of 60. Community activity including article views has its own limit of 300. Other writes, including studio saves, have a separate limit of 300. Exceeding a limit returns HTTP 429. Behind a proxy its clients share these limits. Configure per-client controls at the proxy. The application does not trust forwarded client IP headers.

## Verify a change

With the local database running, use `npm run build` and `npm run test:studio`. The Playwright account tests run against a temporary database. They cover profile updates, password-confirmed recovery code replacement, code reuse, session expiry, cross-origin rejection, protected owner access, role changes, suspension and attempts to read or overwrite another writer's draft.
