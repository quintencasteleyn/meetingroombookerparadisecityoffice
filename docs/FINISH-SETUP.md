# Finish the setup, step by step

*Everything that's still left for you, in order. This is the only place these steps are written out: the README and the status page point here. Last updated: 4 December 2026.*

**You need:** about 30 minutes, your Microsoft 365 admin account (quinten@paradisecity.be), and access to the Supabase project.

**Tip:** open Notepad next to your browser. You'll copy four values (**A**, **B**, **C**, **D**) from one website into the other. Never put them in an email or a chat. Delete them from Notepad when you're done.

| Part | Where | Time |
|---|---|---|
| [1. Let the app send email as you](#1-let-the-app-send-email-as-you) | Microsoft Entra | 10 min |
| [2. Give Supabase the email settings](#2-give-supabase-the-email-settings) | Supabase | 5 min |
| [3. Test: the weekly email](#3-test-the-weekly-email) | the planner | 1 min |
| [4. Send account emails through Microsoft 365](#4-send-account-emails-through-microsoft-365) | Supabase | 5 min |
| [5. Test: the password email](#5-test-the-password-email) | the planner | 2 min |
| [6. Database updates: three files](#6-database-updates-three-files) | Supabase | 3 min |
| [7. Send the team email](#7-send-the-team-email) | Outlook | 5 min |

Something goes wrong? See [If something goes wrong](#if-something-goes-wrong) at the bottom.

---

## 1. Let the app send email as you

The app will send its emails from **quinten@paradisecity.be**: account confirmations, password resets and the weekly email. For that, Microsoft needs to know the app.

1. Go to **https://entra.microsoft.com** and sign in as quinten@paradisecity.be.
2. In the search bar at the top, type **App registrations** and open it.
3. Click **+ New registration** and fill in:
   - **Name:** `Paradise City Office`
   - **Supported account types:** *Accounts in this organizational directory only* (single tenant)
   - **Redirect URI:** leave empty
   - Click **Register**.
4. You're now on the app's **Overview** page. Copy two values to Notepad:
   - **A** = *Application (client) ID*
   - **B** = *Directory (tenant) ID*
5. In the left menu, click **API permissions** → **+ Add a permission** → **Microsoft Graph** → **Application permissions** (not *Delegated permissions*).
   Type `Mail.Send` in the search box, tick **Mail.Send**, and click **Add permissions**.
6. Still on **API permissions**, click **Grant admin consent for Paradise City** → **Yes**.
   The *Mail.Send* row now shows a green tick: *Granted for Paradise City*.
   *Is the button grey?* Then your account isn't a Microsoft 365 admin. Ask whoever manages Microsoft 365 to click it.
7. In the left menu, click **Certificates & secrets** → tab **Client secrets** → **+ New client secret**:
   - **Description:** `Supabase`
   - **Expires:** 730 days (24 months)
   - Click **Add**.
8. Copy the **Value** right away. That's **C**. Don't copy the *Secret ID*.
   The value is hidden as soon as you leave the page. Missed it? Delete that secret and make a new one.
9. Put a reminder in your calendar about 23 months from now: *"Renew the Paradise City Office client secret"*. When it expires, the app stops sending email. To renew, repeat steps 7–8 and put the new value in `MS_CLIENT_SECRET` (part 2).

## 2. Give Supabase the email settings

1. Go to **https://supabase.com/dashboard** and open the Paradise City project (`fsuvlliepsukjrfgyqdu`).
2. In the left menu, click **Edge Functions** → **Secrets**.
3. Add these five. Type the names exactly as written. If a name is already there, give it the new value.

   | Name | Value |
   |---|---|
   | `MS_TENANT_ID` | **B** |
   | `MS_CLIENT_ID` | **A** |
   | `MS_CLIENT_SECRET` | **C** |
   | `MAIL_FROM` | `quinten@paradisecity.be` |
   | `APP_URL` | `https://quintencasteleyn.github.io/meetingroombookerparadisecityoffice/` |

4. Click **Save**. They work straight away; nothing needs to be redeployed.

## 3. Test: the weekly email

1. Open the planner: https://quintencasteleyn.github.io/meetingroombookerparadisecityoffice/ → **Admin** → **Holidays** → *Weekly email* → **Send me a test**.
2. The app says *Test email sent to quinten@paradisecity.be*. Within a minute, an email *"[Test] Who's off next week · …"* from yourself arrives in your inbox.

Only that test email is sent. The automatic Friday email stays switched off until you give the go.

Got an error instead? See [If something goes wrong](#if-something-goes-wrong).

## 4. Send account emails through Microsoft 365

Right now, Supabase's own mailer sends the account confirmation and password reset emails. It only delivers a few emails an hour, and only to a few addresses, so colleagues would most likely never get their confirmation link. This part makes those emails go through your mailbox too. **Do it only after part 3 worked.**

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

## 5. Test: the password email

1. Open the planner in a private browser window, so you're signed out.
2. Click **Forgot password?**, enter `quinten@paradisecity.be`, and send.
3. Within a minute, *"Reset your Paradise City Office password"* arrives, sent by you. The account confirmation emails for colleagues now go the same way.

You don't have to change your password: just ignore the email.

## 6. Database updates: five files

1. **Special days**: the table for the festival, the ski trip…
2. **@paradiesgartenfestival.at**: colleagues with that address can create an account too.
3. **The 2027 festivals**: Jazz Middelheim (15–17 May), Paradise City France (11–13 June), Paradise City (2–4 July), Paradies Garten (16–18 July), Doel Festival (23–24 July) and Touquet Music Beach (27–29 August), as special days.
4. **Recurring days off**: a day off every week, e.g. for someone who works 4 days out of 5 (grey in the calendar).
5. **Colours**: admins choose the app's colours (background, buttons, holiday planner) for everyone in Settings.

Do this for each file, **in this order**:

| # | File |
|---|---|
| 1 | [`20261204000000_special_days.sql`](../supabase/migrations/20261204000000_special_days.sql) |
| 2 | [`20261208000000_paradies_garten_domain.sql`](../supabase/migrations/20261208000000_paradies_garten_domain.sql) |
| 3 | [`20261208000100_festivals_2027.sql`](../supabase/migrations/20261208000100_festivals_2027.sql) |
| 4 | [`20261221000000_recurring_days_off.sql`](../supabase/migrations/20261221000000_recurring_days_off.sql) |
| 5 | [`20261221000100_planner_colours.sql`](../supabase/migrations/20261221000100_planner_colours.sql) |

1. Open the file on GitHub and click the **Copy raw file** button (the copy icon at the top right of the file).
2. In Supabase, left menu → **SQL Editor** → **New query** → paste → **Run**.
   You should see *Success. No rows returned*.

Running a file twice does no harm. Afterwards, the festivals show in orange in the calendar, and you can change them in **Admin** → **Holidays** → **Special days**. The **Recurring day off** button appears at the top of the holiday planner, and admins choose everyone's colours in **Settings → Colours**.

## 7. Send the team email

1. In Outlook, open **Drafts** → *"PCG - Holiday planner & overview"*.
2. In point 1, change the addresses to *"(@paradisecity.be, @touquetmusicbeach.com or @paradiesgartenfestival.at)"*.
3. Point 4 says *"The first one goes out on this Friday"*. The Friday email is still switched off. Before you send, either give Claude the go (see *Later, when you want*), or change the sentence to *"This starts soon."*
4. Put the team in **Bcc**, so replies come only to you, and send.

**Done.** Delete A–D from Notepad.

---

## Later, when you want

- **The Friday email:** tell Claude the go. It needs parts 1–3 done first. Claude then switches on the schedule (Friday afternoon: 15:00 in summer, 14:00 in winter) and helps you set the `CRON_SECRET`: one password in Supabase and in GitHub.
- **Limit the app to your mailbox:** Microsoft's *Mail.Send* application permission lets the app send as *any* mailbox in Paradise City. The client secret only lives in Supabase, but limiting the app to quinten@paradisecity.be is safer. It's done in Exchange Online PowerShell; ask Claude for the steps.

## If something goes wrong

The error shows in the planner after **Send me a test**. For account emails, look in Supabase → **Edge Functions** → `auth-email` → **Logs**.

| What you see | What it means and what to do |
|---|---|
| *Missing function secret* followed by a name | That secret isn't in Supabase → **Edge Functions** → **Secrets**, or its name has a typo (part 2). |
| *Microsoft login failed (400)* or *(401)* | **A**, **B** or **C** is wrong. Most often, the *Secret ID* was copied instead of the *Value*. Make a new client secret (part 1, steps 7–8) and update `MS_CLIENT_SECRET`. |
| *Sending email failed (403)* | Admin consent is missing (part 1, step 6), or *Mail.Send* was added under *Delegated* instead of *Application permissions* (part 1, step 5). |
| *Sending email failed (404)* | `MAIL_FROM` isn't an existing mailbox. Check the spelling. |
| No password email, and the `auth-email` logs say *Invalid hook signature* | `SEND_EMAIL_HOOK_SECRET` doesn't match the hook's secret. Copy it again from the hook (part 4, steps 3–4). |
| No password email, and the `auth-email` logs are empty | The hook isn't switched on, or its URL has a typo (part 4, step 3). |
| Sign-up says *Error sending confirmation email* | Same as the two rows above. To get sign-ups working right away while you look, switch the hook off. |
| Something else | Send Claude the exact message. |
