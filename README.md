# Paradise City Office

One place for the Paradise City office: **book the meeting rooms** and see **who is off** in the holiday planner.

> **The meeting rooms are paused for now.** Their tab, Admin → Rooms and the room questions in the FAQ are hidden; bookings stay in the database. To bring them back, set `ROOMS_ENABLED` to `true` in [`src/lib/features.ts`](src/lib/features.ts).

**What colleagues can do**

*Meeting rooms*

- See the **current week** (Monday–Friday, 07:00–20:00) right away, then browse with ◀ ▶ and jump back with **Today**. On Saturday and Sunday it opens on next week.
- Filter with the dropdown: **All rooms** side by side, or one room at a time.
- **Click or drag** in the calendar to book a slot, in 15-minute steps up to a full day, at most 3 months ahead.
- See who booked what, and for which topic.
- Set up **recurring bookings**: every weekday, weekly, every 2 weeks, or monthly. Dates that are already taken are skipped or put on the waiting list.
- Join the **waiting list** for a taken slot. When that booking is cancelled or moved, the first person waiting gets the room automatically and an email.
- Add **guests**. They receive an email with the details and a calendar file for Outlook.
- Handle a **conflict** in a few clicks. The app shows which rooms are free, or you can use the buttons *Ask to switch rooms*, *Ask for this slot* and *Email the organiser*. Each button opens a ready-to-send email in your own mail app.

*Holiday planner*

- See **who is off, by name, on every day**, one or two months at a time. On a phone the months are shown below each other.
- Everyone is in one calendar, in three groups: **full-time employees** of Paradise City (their days off come in automatically from **Sodiwe** every day, and only from there: nobody adds them by hand), **freelancers and other**, and the **French and Austrian team** (these two add their own days off in the app, also half days).
- Public holidays in Belgium are marked. Every day shows how many people are off (“2 off”); the badge turns amber when a quarter of the team, and at least 3 people, are off.
- Point at a day with the mouse to see the full names of everyone who is off, without clicking.
- **Special days** that the admins add, like the festival or the group ski trip, show in orange with their name, also in the weekly email.
- Click a day to see everyone who is off, who is off this week, and your own days off. Freelancers and the French and Austrian team can also click a day to add days off from that day (or change their own). Full-time employees get a reminder to request their holiday in Sodiwe, which they can switch off.
- **Every Friday** everyone gets an email: who is off next week (“Full week” or the exact days), plus who has days off planned in the 4 weeks after.
- Colleagues only see *that* someone is off, never why. Leave types and balances stay in Sodiwe, and only the absence codes chosen in the sync come over.

*Account*

- Create an account with their **@paradisecity.be**, **@touquetmusicbeach.com** or **@paradiesgartenfestival.at** address (with email confirmation), and choose their **group**: full-time employee, freelancers and other, or French and Austrian team. Full-time employees then confirm who they are by picking their name from the employee list (“Are you one of the following persons?”) the first time they sign in. Colleagues who already had an account are asked once, the first time they sign in.
- Reset a forgotten password by email.
- Pick their own **colours** for the background and buttons. The choice is saved on their account and only affects them.
- Find answers in the **FAQ**, including “How do I change my status? Ask one of the admins”, with the admins' email addresses.

**What admins (quinten@paradisecity.be and whoever they make admin) can do**

- Change or cancel any booking, or **overrule** it when booking. The original owner gets an email.
- Rename rooms and change their capacity and colour.
- Block, unblock or delete colleagues, give other colleagues admin rights, and change anyone's **group**.
- Keep the **list of full-time employees** with their Sodiwe numbers (paste it from Excel). Everyone on it shows up in the planner, also without an account.
- Add, change or remove days off for freelancers and other, and for the French and Austrian team. Full-time employees' days off only come from Sodiwe.
- Add **special days** in **Admin → Holidays**: a name (an emoji works too), the first and last day, and an optional note, like "🎪 Festival" or "⛷️ Group ski trip · Bus leaves at 7:00". Everyone sees them in the calendar and in the weekly email; they don't change anyone's days off.
- Preview the weekly email, send themselves a test, send it right away, switch it off, or send it to a distribution list instead of to everyone.
- See when Sodiwe last synced, whether it worked and when it runs next, at the top of **Admin** on every tab. It warns when there was no sync for more than a day (for example when the computer was off).
- **View the app as a colleague** of each group (their name, top right → *View the app as a colleague in*), to see and try what that colleague sees. Days off they add or change in that view are only a practice: nothing is saved.

| Holiday planner | Phone | Admin → Holidays |
|---|---|---|
| ![Holiday planner](docs/holidays.png) | ![Holiday planner on a phone](docs/holidays-mobile.png) | ![Admin settings for the holiday planner](docs/holidays-admin.png) |
| **Room calendar** | **Booking with conflict help** | **Rooms on a phone** |
| ![Week view](docs/calendar.png) | ![Booking dialog](docs/booking.png) | ![Phone](docs/mobile.png) |

<sub>Screenshots use made-up colleagues, bookings and days off.</sub>

**How it's built:** a React website hosted on **GitHub Pages**, with login, the database and email functions on **Supabase**. Emails are sent through your **Microsoft 365** account. A daily task on a Windows computer copies the days off from Sodiwe (Sodiwe's server only answers certain connections), and a scheduled **GitHub Action** sends the weekly email. The database enforces every rule (no double bookings, who may add days off for whom, and so on), so nobody can get around them.

---

## Already using the room booker? Add the holiday planner (about 20 minutes)

If the room booker is already live, you only need these steps. Each one is explained in full further down.

1. **Database:** run [`20261016000000_holiday_planner.sql`](supabase/migrations/20261016000000_holiday_planner.sql), [`20261026000000_days_off_freelancers_only.sql`](supabase/migrations/20261026000000_days_off_freelancers_only.sql) and [`20261117000000_three_groups.sql`](supabase/migrations/20261117000000_three_groups.sql) and [`20261204000000_special_days.sql`](supabase/migrations/20261204000000_special_days.sql), [`20261208000000_paradies_garten_domain.sql`](supabase/migrations/20261208000000_paradies_garten_domain.sql) and [`20261208000100_festivals_2027.sql`](supabase/migrations/20261208000100_festivals_2027.sql) and [`20261229000000_silae_france.sql`](supabase/migrations/20261229000000_silae_france.sql) from `supabase/migrations/`, in that order, in the Supabase SQL Editor ([step 2](#2-create-the-database)). Running one of these a second time is harmless.
2. **Code:** merge this branch into `main`. GitHub then publishes the new website and deploys the new `holiday-digest` function by itself. Check that both **Deploy website** and **Deploy Supabase functions** turn green in the **Actions** tab. If the functions one didn't run, start it with **Run workflow** ([step 5](#5-deploy-the-email-and-admin-functions)).
3. **Weekly email:** create the `CRON_SECRET` and add it to both Supabase and GitHub ([step 9](#9-the-weekly-holiday-email)).
4. **Employee list:** paste the full-time employees into **Admin → Holidays** ([step 10](#10-fill-in-the-employee-list)).
5. **Sodiwe:** when Sodiwe has sent the certificate, connect it ([step 11](#11-connect-sodiwe)). Until then the planner only shows the days off people add themselves.
6. **Silae (French team):** when RFN has given API access, connect it ([step 12](#12-connect-silae-france)).

Everyone who already has an account is asked which group they're in the next time they sign in. People on the employee list are set to full-time automatically.

---

## One-time setup from scratch (about 60 minutes)

You need to be an admin in GitHub, Supabase and Microsoft 365 (Entra ID). Do the steps in this order.

### 1. Create the Supabase project

1. Go to [supabase.com](https://supabase.com) → **New project**.
2. Name: `paradise-city-office`. Region: **Central EU (Frankfurt)**. Choose a strong database password and store it safely.
3. Wait until the project is ready.

### 2. Create the database

1. In Supabase, open **SQL Editor** → **New query**.
2. Open [`supabase/migrations/20260930000000_init.sql`](supabase/migrations/20260930000000_init.sql) in GitHub, copy **all** of it and paste it into the editor.
3. Click **Run**. You should see *Success. No rows returned*.

This creates the three rooms (Room 1 (MKT side) · 6 people, Room 2 (Middle) · 10, Room 3 (big screen) · 8) and all the rules.

Then run the other files in `supabase/migrations/` the same way, **in date order, each one once**:

| File | What it adds |
|---|---|
| `20261006000000_second_email_domain.sql` | `@touquetmusicbeach.com` addresses can sign up too |
| `20261007000000_waiting_list_weekdays.sql` | waiting list, Monday to Friday only |
| `20261016000000_holiday_planner.sql` | the holiday planner: work status, employee list, days off, weekly email settings |
| `20261026000000_days_off_freelancers_only.sql` | days off are only added by hand for people who aren't full-time employees; full-time employees' come from Sodiwe only |
| `20261117000000_three_groups.sql` | three groups (full-time employee, freelancers and other, French and Austrian team); full-time employees pick their name from the employee list |
| `20261204000000_special_days.sql` | special days that admins add (festival, ski trip…), shown in the calendar and the weekly email |
| `20261208000000_paradies_garten_domain.sql` | `@paradiesgartenfestival.at` addresses can sign up too |
| `20261208000100_festivals_2027.sql` | the 2027 festival dates as special days (Paradise City's own data; skip it for another company) |

> Tip: to check what's already been run, open **Table Editor**. If you see the tables `staff`, `absences` and `app_settings`, the holiday planner file has been run.

### 3. Connect the website and publish it on GitHub Pages

1. In Supabase, open **Project Settings → API Keys** (or **API**) and copy:
   - the **Project URL**, e.g. `https://abcdefgh.supabase.co`. The part before `.supabase.co` is your *project ref*.
   - the **anon / publishable** key. This key is meant to be public, and the database rules protect the data.
2. In GitHub, open this repository → **Settings → Secrets and variables → Actions → Variables** tab → **New repository variable**, and add:

   | Name | Value |
   |---|---|
   | `SUPABASE_URL` | the Project URL |
   | `SUPABASE_ANON_KEY` | the anon / publishable key |
   | `SUPABASE_PROJECT_REF` | the project ref (e.g. `abcdefgh`) |

3. **Settings → Pages** → *Build and deployment* → Source: **GitHub Actions**.
   (GitHub Pages on a *private* repository needs a paid GitHub plan.)
4. Merge this code into the `main` branch. The **Deploy website** action runs automatically (see the **Actions** tab).
   Your site will be at **`https://quintencasteleyn.github.io/meetingroombookerparadisecityoffice/`**. This address is called `APP_URL` below.

### 4. Let the app send email from Microsoft 365

The app sends all emails (account confirmation, password reset, guest invitations, admin notices, the weekly holiday email) from one mailbox through Microsoft Graph. Paradise City sends from the shared mailbox **team-updates@paradisecity.be** (*Paradise City Team*). The app may send only from that mailbox: the Microsoft 365 admin locks it with Exchange's *RBAC for Applications*, so no permission for the whole company is needed. That mailbox is built in; to switch to another one later, set the function secret `MAIL_FROM` and ask the admin to move that lock.

**Step by step: [docs/FINISH-SETUP.md](docs/FINISH-SETUP.md), parts 1–2.** That guide covers this step, the email settings of step 6, and step 7, click by click.

### 5. Deploy the email and admin functions

1. Create a Supabase access token: [supabase.com/dashboard/account/tokens](https://supabase.com/dashboard/account/tokens) → *Generate new token*.
2. GitHub → **Settings → Secrets and variables → Actions → Secrets** tab → **New repository secret**: `SUPABASE_ACCESS_TOKEN` = that token.
3. GitHub → **Actions** → **Deploy Supabase functions** → **Run workflow**. When it's green, Supabase lists 4 functions under **Edge Functions**: `notify`, `admin-users`, `auth-email` and `holiday-digest`.

### 6. Give the functions their settings

Supabase → **Edge Functions → Secrets**:

- `MS_TENANT_ID`, `MS_CLIENT_ID` and `MS_CLIENT_SECRET`: see [docs/FINISH-SETUP.md](docs/FINISH-SETUP.md), part 3.
- Optional: `MAIL_FROM` (default `team-updates@paradisecity.be`) and `APP_URL` (default the GitHub Pages address). Set them only to change those.
- `CRON_SECRET`: see [step 9](#9-the-weekly-holiday-email).

### 7. Configure login and emails in Supabase

Site URL, redirect URLs, email confirmation and the **Send Email hook** that sends confirmation and password-reset emails through Microsoft 365: see [docs/FINISH-SETUP.md](docs/FINISH-SETUP.md), part 5.

### 8. First sign-in

1. Open the website → **Create an account** with **quinten@paradisecity.be** and choose *Full-time employee*. That account automatically becomes admin.
2. Confirm your email with the link you receive, then sign in.
3. Go to **Admin** → copy the sign-up link and share it with the team.

### 9. The weekly holiday email

Every Friday afternoon (15:00 Brussels time in summer, 14:00 in winter, because GitHub runs on UTC) GitHub asks the `holiday-digest` function to send the email about next week. A shared password, the `CRON_SECRET`, makes sure nobody else can trigger it.

> **The Friday schedule is on, starting Friday 8 January 2027** (earlier Fridays are skipped, see `FIRST_FRIDAY` in `.github/workflows/weekly-holiday-email.yml`). Nothing is sent until `CRON_SECRET` is set in both GitHub and Supabase: adding it is the go. Click-by-click: [docs/FINISH-SETUP.md](docs/FINISH-SETUP.md), part 9.

1. **Make up a long random password** (at least 32 characters, letters and digits only), for example with your password manager. This is the `CRON_SECRET`. You don't need to remember it.
2. **Supabase** → **Edge Functions → Secrets** → **Add new secret**: name `CRON_SECRET`, value = that password → **Save**.
3. **GitHub** → this repository → **Settings → Secrets and variables → Actions** → **Secrets** tab → **New repository secret**: name `CRON_SECRET`, value = the **same** password → **Add secret**.
4. **Test it from the app:** sign in → **Admin → Holidays** → *Weekly email* → **Preview** (shows the email on screen) and **Send me a test** (sends it only to you).
5. **Test the schedule:** GitHub → **Actions** → **Weekly holiday email** → **Run workflow**. This really sends the email to everyone (for next week), so do it when you're ready. Running it a second time in the same week does nothing: each week is sent only once.

Who gets it: by default **everyone** (all accounts plus everyone on the employee list), in BCC. In **Admin → Holidays** you can switch to a distribution list (e.g. `iedereen@paradisecity.be`) or switch the email off.

### 10. Fill in the employee list

The employee list says who the full-time employees are, and which Sodiwe number belongs to which email address.

1. Make a list in Excel with three columns: **work email**, **full name**, **Sodiwe worker number** (in Prisma: the *personeelsnummer* / worker number).
2. In the app: **Admin → Holidays** → *Employee list* → **Add or update employees** (and, once the Silae database update has run, choose *Full-time employees in Belgium*).
3. Select the three columns in Excel, copy, and paste them into the box. Typing them works too, one person per line: `sofie@paradisecity.be, Sofie Vermeulen, 1002`.
4. Click **Save**. Running it again with the same email updates that person.

Everyone on the list:
- shows up in the planner and gets the weekly email, also without an account;
- is a full-time employee automatically (also when they sign up later);
- gets their days off from Sodiwe, matched on the worker number.

Only Paradise City's full-time employees (the people in Sodiwe) and the French employees in Silae ([step 12](#12-connect-silae-france)) go on this list. Freelancers and the Austrian team create an account and choose their group. If a full-time employee's email on the list is wrong, that's fine: when they pick their name at first sign-in, the list takes over the address of their account.

### 11. Connect Sodiwe

The days off of full-time employees come from Sodiwe's **Link2Prisma** API ([documentation](https://link2prisma.sodeco.info/documentation/): the manual `MO_Link2Prisma_EN.pdf` and `Schemas/Absences.json`). We only *read* from it. Sodiwe's own address is `https://docs.sodiwe.be/link2prisma/link2prisma.svc` (not the address in the manual). The sync (`scripts/sodiwe-sync.mjs`):

1. asks Link2Prisma for `GET /absences/{date}` (the **approved** absences of all workers of your employer, from a month ago on), with the header `Employer` = your employer number (Paradise City: `29717`), signed with Sodiwe's client certificate;
2. waits while Sodiwe's queue handles the request (`GET /Result/{id}`, usually a few minutes);
3. matches the Sodiwe worker numbers to the employee list and stores the days off as periods: one day per absence, several days in a row (also across a weekend or public holiday) become one period, and up to 4.5 hours on a day counts as half a day.

**Where it runs: a Windows computer, every day at 11:00.** Sodiwe's server only answers certain internet connections. GitHub's servers aren't among them, an office computer is. So the sync runs from a Windows computer with Task Scheduler. If the computer is off or asleep at 11:00, it runs as soon as it's back. Each run reads the last month again, so a missed day catches up the next time.

**Set it up (about 10 minutes, once):**

1. Fill in the employee list first (step 10), or the sync has nobody to match.
2. Have ready:
   - the certificate file Sodiwe sent (`PARADISECITY.pubpri.pfx`);
   - the Supabase **secret** key: Supabase → **Project Settings → API Keys** → a secret key (`sb_secret_…`), or under *Legacy API keys* the **service_role** key. Keep it secret: it can read and change everything.
3. On the computer, open **PowerShell** (Start menu, type "PowerShell") and paste:

   ```powershell
   irm https://raw.githubusercontent.com/quintencasteleyn/meetingroombookerparadisecityoffice/main/scripts/windows/install-sodiwe-sync.ps1 | iex
   ```

   It installs Node.js if needed (Windows may ask for permission), downloads the sync into `%LOCALAPPDATA%\ParadiseCitySodiwe`, asks for the certificate and the key, **tests the connection**, shows what the sync would change, offers to sync right away, and creates the daily 11:00 task (*Paradise City Office - Sodiwe sync*).

**What the window shows, and what to do** (each part starts with a blue `==` line):

| The window shows | What to do |
|---|---|
| `== Node.js (it runs the sync)` | Nothing, if it says *Node.js … is installed*. Otherwise it asks *Install the LTS version of Node.js now?*: press **Enter**, and click **Yes** if Windows asks for permission. |
| `== Downloading the sync`, then `=== Update ===` | **Wait.** The first time it installs what the sync needs, which takes one to three minutes and looks stuck. It ends with *The sync is up to date.* |
| `== The Sodiwe certificate` | A window opens to choose the file; it may open **behind** PowerShell (look in the taskbar, or press Alt+Tab). Choose `PARADISECITY.pubpri.pfx`. The window then shows who the certificate is for and until when: put that date in your calendar. If no window opens, it asks for the path instead: in File Explorer, Shift + right-click the file → **Copy as path**, then right-click in PowerShell to paste, and press Enter. The next time you run the setup, it asks *Keep the certificate you chose last time?*: press Enter. |
| `== The Supabase secret key` | In your browser: [supabase.com](https://supabase.com/dashboard) → your project → **Project Settings** (gear icon) → **API Keys** → copy a **secret key** (`sb_secret_…`; click the eye icon to reveal it), or under *Legacy API keys* the **service_role** key. Back in PowerShell, **right-click** to paste. Nothing appears on screen: the key stays hidden, that's normal. Press **Enter**. It should say *Supabase accepts the key.* If it says *publishable key* or *anon key*, you copied the wrong one. |
| `== Saving the settings` | Nothing: it saves them, encrypted. |
| `== Testing the connection to Sodiwe` | Wait. You see *OK* lines: where the connection comes from, Sodiwe's server is found, the port is open, the certificate is accepted. Then *Sodiwe queued the request…*: Sodiwe's queue takes a few minutes. It ends with *OK: employer 1: … Absence codes: …*. Send that line to Claude: it only holds counts and code numbers. A line starting with *FAILED* means it stopped there: send Claude everything from `== Testing` on. |
| `== What the sync would change (nothing is written yet)` | Wait. It ends with *Dry run, nothing written. Would add or update … and remove …*. |
| *Copy these days off into the holiday planner now? [Y/n]* | Press **Enter** (yes) to fill the planner right away, or **n** to wait for the first daily run. |
| `== The daily task` and *All set* | Done. Close the window. The task runs every day at 11:00. |

If it stops with a red line *The setup stopped: …*, send that line to Claude and paste the setup line again after fixing it.

**Check that it's there:** Start menu → *Task Scheduler* → **Task Scheduler Library** → *Paradise City Office - Sodiwe sync*, with *Next Run Time* tomorrow at 11:00. After a run, **Admin → Holidays → Sodiwe connection** shows the result.

**Which absences.** Sodiwe sends every absence with a number code, and the sync only copies the codes listed in `HOLIDAY_CODES` at the top of `scripts/sodiwe-sync.mjs`: now `100, 138, 200, 201, 800`, the codes in use when the sync started. A code Sodiwe starts using later stays out until it's added there, so new kinds of absence (like sick leave) never appear by themselves. The connection test and the preview list the codes Sodiwe uses (*Absence codes: 100 (12×), …*), and a sync mentions how many days it skipped because of their code. The computer picks up a change to the list at its next run.

**Good to know:**

- The certificate and the key are stored encrypted with Windows' own protection (DPAPI): only that Windows user on that computer can read them. Nothing secret goes to GitHub.
- Every run first downloads the latest version of the sync from this repository's `main` branch, so fixes arrive by themselves. That also means whatever is merged into `main` runs on that computer: only merge changes you trust.
- Each run shows in the planner under **Admin → Holidays → Sodiwe connection**. A log per day is kept in `%LOCALAPPDATA%\ParadiseCitySodiwe\logs` (60 days).
- To sync right away: **Task Scheduler** → *Paradise City Office - Sodiwe sync* → right-click → **Run**. Or in PowerShell: `powershell -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\ParadiseCitySodiwe\run-sodiwe-sync.ps1" -Mode Sync` (also `-Mode Test` or `-Mode Preview`, which writes nothing).
- Settings for this one computer are in `%LOCALAPPDATA%\ParadiseCitySodiwe\settings.json`. `AbsenceCodes` there overrides `HOLIDAY_CODES` (only these codes, separated by commas), and `ExcludeCodes` leaves codes out. Normally you leave both empty.
- To change the certificate or the key, paste the setup line again. To remove everything: `powershell -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\ParadiseCitySodiwe\run-sodiwe-sync.ps1" -Mode Uninstall`.
- Sodiwe's certificate uses an older type of encryption, which Node only opens with `--openssl-legacy-provider`. The scripts add that switch; add it too when you run the sync yourself.

**Still on GitHub (not used now):** the GitHub Action **Sync Sodiwe absences** can run the same sync by hand (*Run workflow*: test, preview or sync), with the certificate as secret `SODIWE_CERT_PFX_BASE64`, `SUPABASE_SERVICE_ROLE_KEY`, and the variables `SODIWE_EMPLOYER`, `SODIWE_BASE_URL`, `SODIWE_EXCLUDE_CODES`, `SODIWE_ABSENCE_CODES`. Its nightly schedule is off, because Sodiwe's server doesn't answer GitHub's servers. Because the repository is public, the sync only ever prints counts in its logs: never names, email addresses, worker numbers or dates.

| The run says | What to do |
|---|---|
| *Sodiwe answered 403 … did not accept the certificate* | The certificate is missing, wrong or expired. Check the certificate secret(s), or ask Sodiwe. |
| *Unsupported PKCS12 PFX data* | Node was started without `--openssl-legacy-provider`. |
| *Sodiwe answered 503 … upstream connect error* | Something between GitHub and Sodiwe blocked the connection (for example a proxy that can't pass a client certificate on). Ask Sodiwe whether they only allow certain IP addresses. |
| *401 … no access to this employer* | The certificate's user has no rights on that employer number. Ask Sodiwe to add them. |
| *404 The given Employer is not found* | Sodiwe doesn't know the value in `SODIWE_EMPLOYER`, or the certificate isn't linked to that employer. Ask Sodiwe for the exact value of the `Employer` header (the employer's external number in Prisma). |
| *port 443 … doesn't answer* | A firewall at Sodiwe blocks the address the request comes from. GitHub's servers have no fixed address; ask Sodiwe which addresses they accept. |
| *did not finish the request within 15 minutes* | Sodiwe's queue was slow. The next day's run tries again, or start it again by hand. |
| *Nobody on the employee list has a Sodiwe number yet* | Paste the employee list in **Admin → Holidays** (step 10). |
| *Nothing is copied yet: which of Sodiwe's absence codes are holidays isn't set* | `HOLIDAY_CODES` in `scripts/sodiwe-sync.mjs` is empty. Send Claude the codes the line lists, and which ones should show. |
| *… skipped because of their absence code* | Sodiwe used a code that isn't in `HOLIDAY_CODES`. If it should show, tell Claude the code (*Absence codes found* lists them). |
| The setup or the task can't run scripts (*execution policy*) | The computer's administrator blocks PowerShell scripts. Ask them to allow it for this task, or use another computer. |

### 12. Connect Silae (France)

The French employees' payroll is in **Silae**, at the accountant RFN (payroll file `PARADISECI`). Their days off come from the mySilae Paie REST API ([documentation](https://silae-api.document360.io/docs/salarieabsences)). We only *read* from it. The sync (`scripts/silae-sync.mjs`, run by GitHub every morning: **Sync Silae absences (France)**):

1. logs in with the API account's ClientID and ClientSecret (OAuth2, `payroll-api-auth.silae.fr`);
2. reads Silae's employee list (`ListeSalaries`) to point out who's missing from ours;
3. for everyone on the employee list with a **Silae number** (matricule), asks for their absences (`SalarieAbsencesV2`, which also says whether a half day is the morning or the afternoon) twice: the approved ones, and all of them. What's only in the second answer isn't approved yet and shows as *requested*;
4. keeps only the absence codes that are holidays (sick leave stays out), leaves out weekends, counts 0.5 day as half a day, and stores periods (Friday + Monday becomes one period).

Silae's terms don't allow connecting AI tools to its API, so the connection is plain code that runs only in GitHub Actions. Claude never gets the keys. The repository is public: the log only shows counts and absence codes. Silae updates its platform between 01:00 and 05:00, so the sync runs at 05:17 UTC (06:17 in winter, 07:17 in summer).

**What RFN arranges with Silae** (their *Modèle 2: Partenaire – client final* API account):

- an **API account** for Paradise City. Silae then invites the email address you give RFN to the [Silae API portal](https://api-portal.silae.fr);
- an **API access configuration** on the file `PARADISECI`, with a Silae user that can only read (a *contact dédié API*).

**Then you (about 15 minutes):**

1. Run the database update [`20261229000000_silae_france.sql`](supabase/migrations/20261229000000_silae_france.sql) in the Supabase SQL Editor (as in [step 2](#2-create-the-database)). This can be done any time: nothing changes for anyone until French employees are on the employee list.
2. Get the three keys (from the Silae API portal, or however RFN shares them): the **ClientID**, a **ClientSecret** (shown only once; it expires after a year) and the **subscription key** of the access configuration, which must be **active**.
3. GitHub → this repository → **Settings** → **Secrets and variables** → **Actions** → **Secrets** → **New repository secret**, three times: `SILAE_CLIENT_ID`, `SILAE_CLIENT_SECRET`, `SILAE_SUBSCRIPTION_KEY`. The sync also needs the variable `SUPABASE_URL` and the secret `SUPABASE_SERVICE_ROLE_KEY` (Supabase → Project Settings → API keys: the *secret* / `service_role` key).
4. **Actions** → **Sync Silae absences (France)** → **Run workflow** → *Test the connection only*. It logs in, counts the employees and their absences, and lists the **absence codes** Silae used since the takeover (December 2024), with totals, e.g. `CP (39×, 120 days), MAL (2×, 5 days)`.
5. **Choose the codes that are holidays** by matching those totals with RFN's lists of absences by type (congés payés, RTT, congé sans solde; never sick leave): tell Claude, or add the variable `SILAE_ABSENCE_CODES`, e.g. `CP,RTT,CSS`. Until then the sync copies nothing and Admin → Holidays says so.
6. **Employee list**, once the codes are set: **Admin → Holidays** → **Add or update employees** → choose *French employees (Silae numbers)* → paste one line per person: work email, full name, Silae number (e.g. `00001`). Their days off added by hand are removed: from then on they come from Silae.
7. **Run workflow** → *Show what would change (write nothing)*, then *Sync for real*. From then on it runs every morning.

Optional variables: `SILAE_DOSSIER` (another payroll file number than `PARADISECI`), `SILAE_EXCLUDE_CODES` (codes that never count), `SILAE_REQUESTS` = `off` (only approved absences), and `SILAE_API_URL` / `SILAE_TOKEN_URL` for Silae's test environment.

| What you see | What to do |
|---|---|
| *Silae is not connected yet* (notice) | One of the three `SILAE_` secrets is missing (step 3). Fine until RFN has given access. |
| *invalid_client* | The ClientID or ClientSecret is wrong, or the ClientSecret expired (it lasts a year). Generate a new one in the portal and update `SILAE_CLIENT_SECRET`. |
| *invalid_grant* | The ClientSecret probably expired: generate a new one. |
| *invalidSubscriptionIdClientIdPair* | The subscription key doesn't belong to this API account, or the access configuration isn't active. |
| *Silae answered 403* | Silae refused access to the payroll file: ask RFN to check the access configuration and its user's rights. |
| *Nobody on the employee list has a Silae number yet* | Step 6. |
| *Nothing is copied yet: which of Silae's absence codes are holidays isn't set* | Step 5. |
| *Silae employees are not on the employee list* | Someone new in Silae: add them (step 6). Admin → Holidays → *Silae connection* shows their Silae numbers. |
| *Silae refused payroll periods in the future* | The sync then reads up to this month only; holidays planned further ahead show once they're in this month's payroll. |

---

## Rules at a glance

| Rule | Value |
|---|---|
| Who can sign up | Only `@paradisecity.be`, `@touquetmusicbeach.com` and `@paradiesgartenfestival.at` addresses |
| Group | Chosen at sign-up (or first sign-in); after that only an admin changes it. On the employee list = full-time employee, or French team with a Silae number |
| Opening hours | 07:00–20:00, Monday to Friday (Brussels time) |
| Booking length | 15 minutes up to the full day, in 15-minute steps |
| How far ahead | 3 months for rooms; 2 years for days off |
| Double bookings | Impossible, enforced by the database |
| Taken slot | Join the waiting list; first come, first served when it frees up |
| Recurring bookings | Weekdays, weekly, every 2 weeks, monthly (max 3 months) |
| Changing bookings | Owners change or cancel their own; admins change, cancel or overrule all |
| Days off | Freelancers and other, and the French and Austrian team, add and change their own, and admins can do it for them; full-time employees' days off only come from Sodiwe, and those of French employees on the employee list only from Silae |
| Weekly email | Friday afternoons (14:00–15:00), about next week plus the 4 weeks after; once per week. Schedule currently off |
| Colours | Personal per account |

## Changing things later

| What | Where |
|---|---|
| Meeting rooms on or off | `ROOMS_ENABLED` in `src/lib/features.ts` (currently off) |
| Room names, capacity, colours | In the app: **Admin → Rooms** (when the rooms are on) |
| Admins | In the app: **Admin → Users → Make admin** |
| Someone's work status | In the app: **Admin → Users** (dropdown). People on the employee list are always full-time |
| The employee list: Sodiwe numbers (Belgium) and Silae numbers (France) | In the app: **Admin → Holidays** |
| Which Silae absence codes are holidays | `HOLIDAY_CODES` in `scripts/silae-sync.mjs`, or the GitHub variable `SILAE_ABSENCE_CODES` |
| Weekly email on/off, recipients | In the app: **Admin → Holidays** |
| Weekly email schedule on/off, day and time | `schedule` / `cron` in `.github/workflows/weekly-holiday-email.yml` (in UTC; currently off) |
| Number of weeks in the weekly email | `EXTRA_WEEKS` in `supabase/functions/_shared/digest.ts` |
| Public holidays | `publicHolidays()` in `supabase/functions/_shared/holidays.ts` |
| Allowed email domains / first admin | `handle_new_user()` in the newest SQL file that defines it, and `ALLOWED_DOMAINS` in `src/pages/AuthPages.tsx` |
| Opening hours / 3-month limit | `bookings_before_write()` in the SQL file, and `src/lib/time.ts` |
| Colour presets | `src/lib/theme.ts` |

Changes to the SQL go in a **new** file in `supabase/migrations/`, which you run in the SQL Editor. Don't re-run the older files.

## Good to know

- **Free Supabase projects pause after about a week without any activity**, e.g. during the Christmas holidays. You can wake the project up in the Supabase dashboard, or upgrade to the Pro plan to avoid this. Once Sodiwe is connected, the daily sync keeps the project awake.
- GitHub runs scheduled actions on a best-effort basis: the Friday email can arrive up to about an hour late when GitHub is busy. If this repository is **public**, GitHub pauses scheduled actions after 60 days without any change to the repository and emails you; click *Enable workflow* in the Actions tab to restart them.
- The calendars update live: when a colleague books a room or adds days off, you see it right away.
- Emails with links open a page with a button that finishes the action. This is on purpose: Microsoft's link scanner would otherwise "use up" the one-time link before the colleague clicks it.

## Troubleshooting

| Problem | Fix |
|---|---|
| Website shows *"Almost there"* | The GitHub variables `SUPABASE_URL` / `SUPABASE_ANON_KEY` are missing. Add them and re-run **Deploy website**. |
| No confirmation / reset email, *Microsoft login failed*, *Sending email failed*, *Missing function secret* | See *If something goes wrong* in [docs/FINISH-SETUP.md](docs/FINISH-SETUP.md#if-something-goes-wrong). |
| Admin page says it can't load users | The `admin-users` function isn't deployed (step 5). |
| The Holidays page is empty or shows an error | One of the database updates in `supabase/migrations/` hasn't been run yet (step 2). |
| **Preview** / **Send me a test** gives an error | The `holiday-digest` function isn't deployed (step 5), or the Microsoft secrets are missing (step 6). |
| **Weekly holiday email** action fails with *Wrong CRON_SECRET* | The `CRON_SECRET` in GitHub and in Supabase aren't exactly the same (step 9). |
| **Sync Sodiwe absences** says *not connected yet* | The secret `SODIWE_CERT_PFX_BASE64` is missing (step 11). This is fine until Sodiwe has sent the certificate. |
| Sync says *mac verify failure* | Wrong certificate password, or the base64 text isn't the whole file (step 11). |
| Sync says *Sodiwe numbers not on the employee list* | Those people are missing in **Admin → Holidays** or have another number there. |
| Someone can't add days off | Full-time employees' days off come from Sodiwe only, and those of French employees on the employee list from Silae only. Check their group in **Admin → Users** and the employee list in **Admin → Holidays**. |
| *Not linked to the employee list* in Admin → Users | A full-time employee whose account doesn't match an entry on the employee list. Fix their email in **Admin → Holidays** (paste their line again with the right email). |

## Developing locally

```bash
cp .env.example .env.local   # fill in the Project URL and anon key
npm install
npm run dev
```

`npm run build` type-checks and builds the site; `npm test` runs the Silae sync's tests (against a fake Silae and a fake Supabase). Every pull request runs both on GitHub.

To try the Sodiwe sync with a saved answer from Sodiwe (writes nothing with `--dry-run`):

```bash
SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… \
  node --openssl-legacy-provider --experimental-strip-types scripts/sodiwe-sync.mjs --file answer.json --dry-run
```
