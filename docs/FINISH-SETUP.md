# Finish the setup, step by step

*Everything that's still left for you, in order. This is the only place these steps are written out: the README and the status page point here. Last updated: 29 December 2026.*

The app sends its emails from the shared mailbox **team-updates@paradisecity.be**, shown as **Paradise City Team**: account confirmations, password resets and the weekly email. Consultrix created it on 15 December. The app may send **only** from that mailbox: Consultrix locks it in Exchange (part 2), so nothing is allowed for the whole company.

## Already done for you (21 December)

- **Sender and address are built in.** The app sends from team-updates@paradisecity.be and links to the planner by itself, so `MAIL_FROM` and `APP_URL` no longer have to be entered in Supabase. You only enter the three Microsoft values (part 3).
- **Reply to Consultrix: ready in your Outlook Drafts.** It's in the ticket thread *"RE: PCG - Claude x mail outlook connectie - T20261125.0038 - Update"*, addressed to support@consultrix.be. It isn't sent: you fill in two IDs first (part 2).
- **The Friday email is scheduled** for every Friday at 14:00 (15:00 in summer), starting **Friday 8 January 2027**. It still sends **nothing** until you add the `CRON_SECRET` (part 9): that's your go. Christmas Day and New Year's Day are skipped either way.
- **The team email draft is left as it is.** Its screenshots would be lost if it were edited from here, so the two small text changes are yours (part 8).

## Already done for you (29 December): the French team's days off from Silae

RFN answered on 29 December: they can give read access to Silae's API, the payroll file is `PARADISECI`, and they sent the four French employees' Silae numbers. Built and tested since:

- **The sync** (`scripts/silae-sync.mjs`): every morning, GitHub copies the days off of the French employees on the employee list from Silae: approved ones, and requests that aren't approved yet (shown as *requested*). Sick leave stays out. It was tested against a fake Silae and a fake database, including that the public GitHub log never shows names, numbers or dates.
- **The planner:** a Silae number on the employee list (Admin → Holidays), a *Silae connection (France)* card and status line, and *from Silae* on those days off. French employees on the list no longer add days off by hand; the Austrian team and other French colleagues still do. Nothing changes until you run the database update (part 10).
- **Reply to RFN: ready in your Outlook Drafts** (*"RE: Paradise City Group (Touquet Music Beach Festival) - API connectie RFN …"*), not sent. It asks only for what's still missing: the access itself (the three keys), and whether they restrict access by IP address.

What's left can only be done with your own access: Microsoft Entra, the Supabase dashboard, the GitHub and Supabase secrets, and sending emails.

## How the app sends email: the options

The app has to send two kinds of email:
- **the weekly "who's off" email**, every Friday;
- **sign-up confirmations and password resets**, at any moment, without anyone doing anything.

The second kind is why a fully manual setup isn't enough: colleagues have to get their confirmation link straight away.

| # | Option | Cost | Covers | What it takes | Verdict |
|---|---|---|---|---|---|
| 1 | **The app may send only as team-updates@** (Exchange *RBAC for Applications*) | **Free** | Everything: Friday email, sign-up and password emails, booking emails | You: register the app (part 1) and send the reply that's ready in your Drafts (part 2). Consultrix: a few PowerShell commands, once. No code change. | ⭐ **Preferred.** This guide follows it. |
| 2 | Company-wide *Mail.Send* (the first request) | Free | Everything | — | ❌ Refused by Consultrix: the app could send as anyone in the company. |
| 3 | A weekly draft in team-updates@ that you send yourself | Free | Only the Friday email | The same kind of Consultrix permission as option 1 (write access instead of send access), plus your time every Friday | ❌ No gain over option 1. |
| 4 | Free email service, e.g. Brevo (free plan: a few hundred emails a day) | Free | Everything | Whoever manages the paradisecity.be domain adds a few DNS records. Claude adapts the app (1–2 hours). | 🔁 **Best backup** if Consultrix refuses option 1. |
| 5 | Power Automate Premium | About €15 per month (one licence; check Microsoft's current price) | Everything | You: buy the licence and make a flow. Claude adapts the app (about half a day). | 🔁 Only if options 1 and 4 are both impossible. |
| 6 | Manual Friday email: a *Copy email* button in Admin → Holidays, plus a Friday reminder in your calendar | Free | Only the Friday email, about 2 minutes of your time each Friday | Claude builds it (about 1 hour). You paste it into a new email from **Paradise City Team** (your *Send As* right) and send. | 🩹 Stopgap for the Friday email only; sign-up emails still need option 1, 4 or 5. |

**Why option 1:**
- It costs nothing.
- It's the safest: the app can send from one mailbox only.
- It needs no code change.
- Everything goes out automatically.
- It only asks Consultrix for a one-time action, and the reply to them is already written.

**If Consultrix says no:** ask whoever manages the paradisecity.be domain whether they can add DNS records (option 4). If they can't either, it's option 5.

**You need:** about 30 minutes, access to Microsoft Entra to register an app, access to the Supabase project, and Consultrix for part 2.

**Tip:** open Notepad next to your browser. You'll copy five values, **A** to **E**:
- **A**, **B** and **E** are IDs. They're fine to send to Consultrix.
- **C** and **D** are secrets. Never put them in an email or a chat.

Delete them from Notepad when you're done.

| Part | Who | Where | Time |
|---|---|---|---|
| [1. Register the app](#1-register-the-app) | you | Microsoft Entra | 5 min |
| [2. Send the reply to Consultrix](#2-send-the-reply-to-consultrix) | you, then Consultrix | Outlook, Exchange Online | 2 min, then up to 2 hours |
| [3. Give Supabase the Microsoft values](#3-give-supabase-the-microsoft-values) | you | Supabase | 3 min |
| [4. Test: the weekly email](#4-test-the-weekly-email) | you | the planner | 1 min |
| [5. Send account emails through Microsoft 365](#5-send-account-emails-through-microsoft-365) | you | Supabase | 5 min |
| [6. Test: the password email](#6-test-the-password-email) | you | the planner | 2 min |
| [7. Database updates: three files](#7-database-updates-three-files) | you | Supabase | 3 min |
| [8. Send the team email](#8-send-the-team-email) | you | Outlook | 5 min |
| [9. Switch on the Friday email](#9-switch-on-the-friday-email) | you | Supabase, GitHub | 5 min |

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

## 2. Send the reply to Consultrix

Consultrix gives the app permission to send **only** as team-updates@paradisecity.be. This uses Exchange's *RBAC for Applications*. Nothing is granted in Entra, so the app can't send as anyone else.

The reply is ready in your Outlook:

1. In Outlook, open **Drafts** → *"RE: PCG - Claude x mail outlook connectie - T20261125.0038 - Update"*.
2. Fill in the two IDs. They're in the list and in the commands:
   - Replace every **[A INVULLEN]** with **A** (4 times).
   - Replace every **[E INVULLEN]** with **E** (2 times).
   - Tip: in Outlook on your computer, **Ctrl+H** replaces them all at once.
3. Check that no *[… INVULLEN]* is left, and send.

Never send **C** (the secret).

After Consultrix confirms, Microsoft can take **up to 2 hours** to apply it. You can already do part 3 in the meantime.

## 3. Give Supabase the Microsoft values

1. Go to **https://supabase.com/dashboard** and open the Paradise City project (`fsuvlliepsukjrfgyqdu`).
2. In the left menu, click **Edge Functions** → **Secrets**.
3. Add these three. Type the names exactly as written. If a name is already there, give it the new value.

   | Name | Value |
   |---|---|
   | `MS_TENANT_ID` | **B** |
   | `MS_CLIENT_ID` | **A** |
   | `MS_CLIENT_SECRET` | **C** |

4. Do `MAIL_FROM` or `APP_URL` already appear in the list, from an earlier try? Delete them (**…** → **Delete**). The app now uses team-updates@paradisecity.be and the planner's address by itself.
   A leftover `MAIL_FROM` with quinten@paradisecity.be would fail, because the app may only send as team-updates@.
5. Click **Save**. They work straight away; nothing needs to be redeployed.

## 4. Test: the weekly email

**Do this after Consultrix confirmed part 2.**

1. Open the planner: https://quintencasteleyn.github.io/meetingroombookerparadisecityoffice/ → **Admin** → **Holidays** → *Weekly email* → **Send me a test**.
2. The app says *Test email sent to quinten@paradisecity.be*. Within a minute, an email *"[Test] Who's off next week · …"* from **Paradise City Team** arrives in your inbox.

Only that test email is sent.

Got *Sending email failed (403)*? Microsoft hasn't applied part 2 yet. Wait an hour and try again. Other errors: see [If something goes wrong](#if-something-goes-wrong).

## 5. Send account emails through Microsoft 365

Right now, Supabase's own mailer sends the account confirmation and password reset emails. It only delivers a few emails an hour, and only to a few addresses, so colleagues would most likely never get their confirmation link. This part makes those emails go through team-updates@ too. **Do it only after part 4 worked.**

1. In Supabase, left menu → **Authentication** → **URL Configuration**. Check and save (you set these in October, so they're probably right already):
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

**Do this after part 6 worked**, so colleagues get their confirmation email when they sign up.

1. In Outlook, open **Drafts** → *"PCG - Holiday planner & overview"*.
2. In point 1, change *"(@paradisecity.be or @touquetmusicbeach.com)"* to *"(@paradisecity.be, @touquetmusicbeach.com or @paradiesgartenfestival.at)"*.
3. At the end of point 4, change *"The first one goes out on this Friday"* to *"The first one goes out on Friday 8 January."*
4. Put the team in **Bcc**, so replies come only to you, and send.

## 9. Switch on the Friday email

The schedule is ready (every Friday at 14:00, 15:00 in summer, first on **Friday 8 January 2027**). This part is your go: until both secrets below exist, nothing is sent.

1. **Check who gets it:** planner → **Admin** → **Holidays** → *Weekly email*.
   - By default it goes to everyone: all accounts plus everyone on the employee list, in BCC. You can switch to a list of addresses instead.
   - **Preview** shows the email and how many people would get it.
   - *Send the weekly email automatically* must be ticked (it is by default).
2. **Make a password** for the `CRON_SECRET`, letters and digits only. For example, in PowerShell on your computer:

   ```powershell
   [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
   ```

   This gives 64 random letters and digits. Copy them. You don't need to remember them.
3. **Supabase** → **Edge Functions** → **Secrets**: add `CRON_SECRET` = that password → **Save**.
4. **GitHub** → this repository → **Settings** → **Secrets and variables** → **Actions** → tab **Secrets** → **New repository secret**: `CRON_SECRET` = the **same** password → **Add secret**.

That's it. Each Friday, GitHub → **Actions** → *Weekly holiday email* shows the run. On 25 December and 1 January it says *starts on Friday 2027-01-08, skipping*.

Don't click **Run workflow** there: that sends the email to everyone right away.

**Done.** Delete A–E and the password from Notepad.

## 10. The French team: Silae

*The full technical explanation is in the README, [step 12](../README.md#12-connect-silae-france).*

**Where it stands (29 December).** Everything on our side is built and tested. What's missing is **access**: every call to Silae's API needs three keys, and RFN hasn't sent them yet. Karel's email of 29 December has the payroll file number (`PARADISECI`), the four Silae numbers and the list of absences since the takeover, but no keys. There's nothing else from Silae or RFN in your mailbox either. Without the keys Silae refuses every request, and Claude isn't allowed to call Silae anyway: Silae's terms forbid AI tools on its API. The sync runs on GitHub.

The three keys:

| Key | What it is | Where it comes from |
|---|---|---|
| **ClientID** | The name of the API account | Silae's API portal (api-portal.silae.fr), once Silae has made an API account for Paradise City at RFN's request |
| **ClientSecret** | The password of that account; expires after a year | Generated in the same portal; shown only once |
| **Subscription key** | Decides which payroll file the account can read (here: `PARADISECI`, read only) | The *API access configuration* RFN sets up in Silae; the key is in the portal |

How RFN gets them to you (an invitation to the portal, or another way) is up to them.

### Now: two steps that don't need RFN

1. **Send the reply to RFN** from your Drafts (read it first). It asks only for the keys and whether Silae restricts access by IP address.
2. **Run the database update** `20261229000000_silae_france.sql`. You can do this today: it changes nothing for anyone until French employees are on the employee list (step 5).

   *What it does:* the employee list gets a column for the Silae number; days off can come from Silae; the planner gets a place for the Silae sync's status. Someone on the list **with** a Silae number belongs to the French team and gets their days off from Silae; **without** one, they're a full-time employee in Belgium (Sodiwe), as now.

   *How:*
   1. Open the file on GitHub: [`supabase/migrations/20261229000000_silae_france.sql`](../supabase/migrations/20261229000000_silae_france.sql).
   2. Click **Copy raw file** (the copy icon at the top right of the file, next to *Raw*).
   3. Go to [supabase.com/dashboard](https://supabase.com/dashboard) → your project → left menu **SQL Editor** → **New query** (the **+** at the top).
   4. Click in the empty editor, paste (Ctrl+V), and click **Run** (bottom right, or Ctrl+Enter).
   5. You should see **Success. No rows returned**. Supabase may first warn that the query has a *destructive operation*: that's about the lines that replace two old rules and an old function (`holiday_people`) with new versions. Confirm to run it. No data is removed.

   *Check that it worked:* open the planner → **Admin** → **Holidays**. The *Silae connection (France)* card at the bottom now says **"Not connected yet"** (before, it said *"Not set up yet. First run the database update…"*). And **Add or update employees** now asks *"Whose numbers are these?"*, with *Full-time employees in Belgium (Sodiwe numbers)* or *French employees (Silae numbers)*.

   Running it twice does no harm. If you see an error instead of *Success*, copy the red text and send it to Claude.

### When RFN has sent the keys

3. **Add the keys to GitHub:** this repository → **Settings** → **Secrets and variables** → **Actions** → tab **Secrets** → **New repository secret**, three times:
   - `SILAE_CLIENT_ID` = the ClientID
   - `SILAE_CLIENT_SECRET` = the ClientSecret
   - `SILAE_SUBSCRIPTION_KEY` = the subscription key

   Also needed, once: the secret `SUPABASE_SERVICE_ROLE_KEY` (Supabase → **Project Settings** → **API Keys** → the *secret* key) and the variable `SUPABASE_URL` (tab **Variables**; most likely already there).
4. **Test the connection:** GitHub → **Actions** → **Sync Silae absences (France)** → **Run workflow** → choose *Test the connection only* → **Run workflow**. When it's done (a minute), open the run. It shows whether Silae accepted the keys, how many employees it sees, and a line starting with **Absence codes since 2024-12**: each code Silae uses with how many absences and days since the takeover. Send that line to Claude. Claude matches it with RFN's lists of 2025–2026 (congés payés, RTT, congé sans solde, maladie, jour férié non payé, cancellations) and sets the codes, so there's nothing to ask RFN. Suggested for the planner: congés payés, RTT and congé sans solde. Never sick leave; and not *jour férié non payé*, which would show one person off on a French public holiday that everyone in France has off.
5. **Put the French employees on the employee list**, once the codes are set (not before, or their own days off disappear before Silae fills them): **Admin** → **Holidays** → **Add or update employees** → *French employees (Silae numbers)* → paste the four lines Claude gave you (work email, name, Silae number) → **Save**.
6. **Go:** **Run workflow** → *Show what would change (write nothing)* and check the result, then **Run workflow** → *Sync for real*. From then on it runs every morning by itself. **Admin** → **Holidays** → *Silae connection (France)* shows the last result.

Put a reminder in your calendar to **renew the ClientSecret** about 11 months after you receive it (in the Silae API portal, or by asking RFN), and update `SILAE_CLIENT_SECRET` in GitHub.

---

## Later

- **Renew the client secret** about 23 months after part 1 (your calendar reminder).
- **Renew the Silae ClientSecret** every year (part 10).
- **Stop the Friday email** at any time: untick *Send the weekly email automatically* in **Admin** → **Holidays**.
- **Replies and bounces** of the weekly email arrive in team-updates@. You have *Full Access*, so you'll find it in Outlook under **Paradise City Team**.

## If something goes wrong

The error shows in the planner after **Send me a test**. For account emails, look in Supabase → **Edge Functions** → `auth-email` → **Logs**. For the Friday email, look in GitHub → **Actions** → *Weekly holiday email*.

| What you see | What it means and what to do |
|---|---|
| *Missing function secret* followed by a name | That secret isn't in Supabase → **Edge Functions** → **Secrets**, or its name has a typo (part 3). |
| *Microsoft login failed (400)* or *(401)* | **A**, **B** or **C** is wrong. Most often, the *Secret ID* was copied instead of the *Value*. Make a new client secret (part 1, steps 6–7) and update `MS_CLIENT_SECRET`. |
| *Sending email failed (403)* | The app isn't allowed to send as team-updates@ yet. Did Consultrix confirm part 2? Then wait up to 2 hours after their confirmation. Is an old `MAIL_FROM` with another address still in Supabase? Delete it (part 3, step 4). Still failing? Ask Consultrix to run the last command of part 2 (`Test-ServicePrincipalAuthorization`) and send you the result. |
| *Sending email failed (404)* | A leftover `MAIL_FROM` in Supabase points to a mailbox that doesn't exist. Delete it (part 3, step 4). |
| No password email, and the `auth-email` logs say *Invalid hook signature* | `SEND_EMAIL_HOOK_SECRET` doesn't match the hook's secret. Copy it again from the hook (part 5, steps 3–4). |
| No password email, and the `auth-email` logs are empty | The hook isn't switched on, or its URL has a typo (part 5, step 3). |
| Sign-up says *Error sending confirmation email* | Same as the two rows above. To get sign-ups working right away while you look, switch the hook off. |
| The Friday run in GitHub says *isn't switched on yet* | `CRON_SECRET` is missing in GitHub (part 9, step 4). |
| The Friday run in GitHub says *Wrong CRON_SECRET* | The passwords in Supabase and GitHub differ. Paste the same one in both (part 9, steps 3–4). |
| The Friday run says *switched off in Admin → Holidays* | Tick *Send the weekly email automatically* again (part 9, step 1). |
| Something else | Send Claude the exact message. |
