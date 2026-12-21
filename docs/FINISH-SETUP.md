# Finish the setup, step by step

*Everything that's still left for you, in order. This is the only place these steps are written out: the README and the status page point here. Last updated: 21 December 2026.*

The app sends its emails from the shared mailbox **team-updates@paradisecity.be**, shown as **Paradise City Team**: account confirmations, password resets and the weekly email. Consultrix created it on 15 December. The app may send **only** from that mailbox: Consultrix locks it in Exchange (part 2), so nothing is allowed for the whole company.

**You need:** about 30 minutes, access to Microsoft Entra to register an app, access to the Supabase project, and Consultrix for part 2.

**Tip:** open Notepad next to your browser. You'll copy five values, **A** to **E**:
- **A**, **B** and **E** are IDs. They're fine to send to Consultrix.
- **C** and **D** are secrets. Never put them in an email or a chat.

Delete them from Notepad when you're done.

| Part | Who | Where | Time |
|---|---|---|---|
| [1. Register the app](#1-register-the-app) | you | Microsoft Entra | 5 min |
| [2. Lock the app to team-updates@](#2-lock-the-app-to-team-updates) | Consultrix | Exchange Online | 10 min, then up to 2 hours |
| [3. Give Supabase the email settings](#3-give-supabase-the-email-settings) | you | Supabase | 5 min |
| [4. Test: the weekly email](#4-test-the-weekly-email) | you | the planner | 1 min |
| [5. Send account emails through Microsoft 365](#5-send-account-emails-through-microsoft-365) | you | Supabase | 5 min |
| [6. Test: the password email](#6-test-the-password-email) | you | the planner | 2 min |
| [7. Database updates: three files](#7-database-updates-three-files) | you | Supabase | 3 min |
| [8. Send the team email](#8-send-the-team-email) | you | Outlook | 5 min |

Something goes wrong? See [If something goes wrong](#if-something-goes-wrong) at the bottom.

---

## 1. Register the app

Microsoft needs to know the app before it may send email. In this part you add **no permissions**: that's part 2, done by Consultrix and limited to one mailbox.

1. Go to **https://entra.microsoft.com** and sign in as quinten@paradisecity.be.
2. In the search bar at the top, type **App registrations** and open it.
3. Click **+ New registration** and fill in:
   - **Name:** `Paradise City Office`
   - **Supported account types:** *Accounts in this organizational directory only* (single tenant)
   - **Redirect URI:** leave empty
   - Click **Register**.

   *Is **New registration** grey, or do you get "insufficient privileges"?* Ask Consultrix to do steps 1–3 and to make you **owner** of the app. You can then do the rest yourself.

   *Did you already register "Paradise City Office" earlier?* Use that one. If **API permissions** shows *Mail.Send*, click **…** on that row → **Remove permission**. The permission comes from part 2 instead.
4. You're now on the app's **Overview** page. Copy two values to Notepad:
   - **A** = *Application (client) ID*
   - **B** = *Directory (tenant) ID*
5. **Don't add API permissions.** Skip the *API permissions* page.
6. In the left menu, click **Certificates & secrets** → tab **Client secrets** → **+ New client secret**:
   - **Description:** `Supabase`
   - **Expires:** 730 days (24 months)
   - Click **Add**.
7. Copy the **Value** right away. That's **C**. Don't copy the *Secret ID*.
   The value is hidden as soon as you leave the page. Missed it? Delete that secret and make a new one.
8. In the search bar at the top, type **Enterprise applications** and open it. Search for *Paradise City Office* and open it.
   Copy its **Object ID**. That's **E**. It's a different number from the one on the app registration page.
9. Put a reminder in your calendar about 23 months from now: *"Renew the Paradise City Office client secret"*.
   When the secret expires, the app stops sending email. To renew, repeat steps 6–7 and put the new value in `MS_CLIENT_SECRET` (part 3).

## 2. Lock the app to team-updates@

Consultrix gives the app permission to send **only** as team-updates@paradisecity.be. This uses Exchange's *RBAC for Applications*. Nothing is granted in Entra, so the app can't send as anyone else.

Reply on the Consultrix ticket (**T20261125.0038**) with the text below. Fill in **A** and **E** first, in the text and in the commands:

> Dag Yannick,
>
> Bedankt voor het aanmaken van de mailbox!
>
> De wekelijkse mail wordt opgesteld door onze interne planner-app, die ook de bevestigingsmails bij het aanmelden verstuurt. Die app moet dus zelf kunnen mailen, maar enkel vanaf team-updates@paradisecity.be.
>
> Daarom de vraag om de app via Exchange "RBAC for Applications" Mail.Send te geven op enkel deze ene mailbox. In Entra wordt geen toestemming voor de hele tenant gevraagd: de app-registratie heeft geen API-permissies.
>
> - App-registratie: Paradise City Office
> - Application (client) ID: [A]
> - Object ID (Enterprise application): [E]
>
> Commando's (Exchange Online PowerShell) staan hieronder. Zo kan de app alleen als team-updates@ mailen, niet als andere gebruikers.
>
> Met vriendelijke groeten,
> Quinten

```powershell
Connect-ExchangeOnline
New-ServicePrincipal -AppId [A] -ObjectId [E] -DisplayName "Paradise City Office"
New-ManagementScope -Name "Paradise City Office - team-updates" -RecipientRestrictionFilter "PrimarySmtpAddress -eq 'team-updates@paradisecity.be'"
New-ManagementRoleAssignment -App [A] -Role "Application Mail.Send" -CustomResourceScope "Paradise City Office - team-updates"
Test-ServicePrincipalAuthorization -Identity [A] -Resource team-updates@paradisecity.be
```

Never send **C** (the secret).

After Consultrix confirms, Microsoft can take **up to 2 hours** to apply it. You can already do part 3 in the meantime.

## 3. Give Supabase the email settings

1. Go to **https://supabase.com/dashboard** and open the Paradise City project (`fsuvlliepsukjrfgyqdu`).
2. In the left menu, click **Edge Functions** → **Secrets**.
3. Add these five. Type the names exactly as written. If a name is already there, give it the new value.

   | Name | Value |
   |---|---|
   | `MS_TENANT_ID` | **B** |
   | `MS_CLIENT_ID` | **A** |
   | `MS_CLIENT_SECRET` | **C** |
   | `MAIL_FROM` | `team-updates@paradisecity.be` |
   | `APP_URL` | `https://quintencasteleyn.github.io/meetingroombookerparadisecityoffice/` |

4. Click **Save**. They work straight away; nothing needs to be redeployed.

## 4. Test: the weekly email

**Do this after Consultrix confirmed part 2.**

1. Open the planner: https://quintencasteleyn.github.io/meetingroombookerparadisecityoffice/ → **Admin** → **Holidays** → *Weekly email* → **Send me a test**.
2. The app says *Test email sent to quinten@paradisecity.be*. Within a minute, an email *"[Test] Who's off next week · …"* from **Paradise City Team** arrives in your inbox.

Only that test email is sent. The automatic Friday email stays switched off until you give the go.

Got *Sending email failed (403)*? Microsoft hasn't applied part 2 yet. Wait an hour and try again. Other errors: see [If something goes wrong](#if-something-goes-wrong).

## 5. Send account emails through Microsoft 365

Right now, Supabase's own mailer sends the account confirmation and password reset emails. It only delivers a few emails an hour, and only to a few addresses, so colleagues would most likely never get their confirmation link. This part makes those emails go through team-updates@ too. **Do it only after part 4 worked.**

1. In Supabase, left menu → **Authentication** → **URL Configuration**. Check and save:
   - **Site URL:** `https://quintencasteleyn.github.io/meetingroombookerparadisecityoffice/`
   - **Redirect URLs:** the list contains `https://quintencasteleyn.github.io/meetingroombookerparadisecityoffice/**` (with the two stars). Click **Add URL** if it's missing.
2. **Authentication** → **Sign In / Providers** → **Email**. Check and save:
   - **Confirm email:** on
   - **Minimum password length:** 8
3. **Authentication** → **Auth Hooks** (sometimes just *Hooks*) → **Add hook** → **Send Email hook**:
   - **Hook type:** HTTPS
   - **URL:** `https://fsuvlliepsukjrfgyqdu.supabase.co/functions/v1/auth-email`
   - Click **Generate secret** and copy it to Notepad. That's **D**, and it starts with `v1,whsec_`.
   - Make sure the hook is switched on, then click **Create hook** (or **Save**).
4. Go straight back to **Edge Functions** → **Secrets** and add:

   | Name | Value |
   |---|---|
   | `SEND_EMAIL_HOOK_SECRET` | **D** (the whole thing, including `v1,whsec_`) |

   Click **Save**. Do steps 3 and 4 right after each other: in between, sign-up and password emails fail.

## 6. Test: the password email

1. Open the planner in a private browser window, so you're signed out.
2. Click **Forgot password?**, enter `quinten@paradisecity.be`, and send.
3. Within a minute, *"Reset your Paradise City Office password"* arrives from **Paradise City Team**. The account confirmation emails for colleagues now go the same way.

You don't have to change your password: just ignore the email.

## 7. Database updates: three files

*Already done? Skip this part.*

1. **Special days**: the table for the festival, the ski trip…
2. **@paradiesgartenfestival.at**: colleagues with that address can create an account too.
3. **The 2027 festivals**: Jazz Middelheim (15–17 May), Paradise City France (11–13 June), Paradise City (2–4 July), Paradies Garten (16–18 July), Doel Festival (23–24 July) and Touquet Music Beach (27–29 August), as special days.

Do this for each file, **in this order**:

| # | File |
|---|---|
| 1 | [`20261204000000_special_days.sql`](../supabase/migrations/20261204000000_special_days.sql) |
| 2 | [`20261208000000_paradies_garten_domain.sql`](../supabase/migrations/20261208000000_paradies_garten_domain.sql) |
| 3 | [`20261208000100_festivals_2027.sql`](../supabase/migrations/20261208000100_festivals_2027.sql) |

1. Open the file on GitHub and click the **Copy raw file** button (the copy icon at the top right of the file).
2. In Supabase, left menu → **SQL Editor** → **New query** → paste → **Run**.
   You should see *Success. No rows returned*.

Running a file twice does no harm. Afterwards, the festivals show in orange in the calendar, and you can change them in **Admin** → **Holidays** → **Special days**.

## 8. Send the team email

1. In Outlook, open **Drafts** → *"PCG - Holiday planner & overview"*.
2. In point 1, change the addresses to *"(@paradisecity.be, @touquetmusicbeach.com or @paradiesgartenfestival.at)"*.
3. Point 4 says *"The first one goes out on this Friday"*. Change it to *"The first one goes out on Friday 8 January."*
   The next two Fridays are Christmas Day and New Year's Day, and the Friday email is still switched off until your go (see below).
4. Put the team in **Bcc**, so replies come only to you, and send.

**Done.** Delete A–E from Notepad.

---

## Later, when you want

- **The Friday email:** tell Claude the go, best from Friday 8 January. It needs parts 1–4 done first. Claude then switches on the schedule (Friday afternoon: 15:00 in summer, 14:00 in winter) and helps you set the `CRON_SECRET`: one password in Supabase and in GitHub.
  The weekly email goes to team-updates@ itself, with everyone in BCC. You have *Full Access* to that mailbox, so you'll find it in Outlook under **Paradise City Team**, together with any replies.
- **Renew the client secret** about 23 months after part 1 (your calendar reminder).

## If something goes wrong

The error shows in the planner after **Send me a test**. For account emails, look in Supabase → **Edge Functions** → `auth-email` → **Logs**.

| What you see | What it means and what to do |
|---|---|
| *Missing function secret* followed by a name | That secret isn't in Supabase → **Edge Functions** → **Secrets**, or its name has a typo (part 3). |
| *Microsoft login failed (400)* or *(401)* | **A**, **B** or **C** is wrong. Most often, the *Secret ID* was copied instead of the *Value*. Make a new client secret (part 1, steps 6–7) and update `MS_CLIENT_SECRET`. |
| *Sending email failed (403)* | The app isn't allowed to send as team-updates@ yet. Did Consultrix confirm part 2? Then wait up to 2 hours after their confirmation. Still failing after that? Ask Consultrix to run the last command of part 2 (`Test-ServicePrincipalAuthorization`) and send you the result. |
| *Sending email failed (404)* | `MAIL_FROM` isn't an existing mailbox. It must be exactly `team-updates@paradisecity.be`. |
| No password email, and the `auth-email` logs say *Invalid hook signature* | `SEND_EMAIL_HOOK_SECRET` doesn't match the hook's secret. Copy it again from the hook (part 5, steps 3–4). |
| No password email, and the `auth-email` logs are empty | The hook isn't switched on, or its URL has a typo (part 5, step 3). |
| Sign-up says *Error sending confirmation email* | Same as the two rows above. To get sign-ups working right away while you look, switch the hook off. |
| Something else | Send Claude the exact message. |
