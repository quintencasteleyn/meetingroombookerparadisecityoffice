# Paradise City Office: status

*Last updated: 29 December 2026*

## At a glance

| Part | Status |
|---|---|
| Website | ✅ Live at https://quintencasteleyn.github.io/meetingroombookerparadisecityoffice/ |
| Holiday planner | ✅ Live. Freelancers and other, and the French and Austrian team, add their own days off; full-time employees' days off will come from Sodiwe |
| Three groups | ✅ Live (full-time employee, freelancers and other, French and Austrian team) |
| FAQ | ✅ Live, including "How do I change my status? Ask one of the admins" |
| Meeting rooms | ⏸️ Paused: hidden from the menu, Admin and the FAQ. Bookings are kept |
| Weekly "who's off" email | ⏸️ Built and scheduled for Fridays from **8 January 2027**, but nothing is sent until you add the `CRON_SECRET` (your go) and sending from Microsoft 365 is set up. It sends from the shared mailbox team-updates@paradisecity.be (*Paradise City Team*) |
| Sodiwe connection | ✅ **Works from your computer** (4 December): certificate accepted, 64 days off for 7 employees read. Runs every day at 11:00 |
| Silae connection (French team) | 🔧 **Built and tested** (29 December), waiting for the API keys from RFN/Silae and the database update (FINISH-SETUP part 10). Runs every morning on GitHub once the keys are there |
| Admin "view as" | ✅ Admins can see and try the app as a colleague of each group; days off added that way are a practice, never saved |

## Done

- Holiday planner: one or two months side by side (stacked on a phone), names on every day, Belgian public holidays, "off today / this week / your days off" panel.
- Three groups, chosen at sign-up or the first time someone signs in: **full-time employee** (Paradise City, days off from Sodiwe), **freelancers and other**, and **French and Austrian team** (these two add their own days off).
- Full-time employees confirm who they are by picking their name ("Are you one of the following persons?"). That links their account to their Sodiwe days off, also when the email on the list was different. The names are only shown after signing in, not on the public sign-up page.
- Days off by hand only for people who aren't full-time employees (by themselves, or by an admin for them). Full-time employees' days off only come from Sodiwe; the database enforces it.
- Employee list in Admin → Holidays: paste email, name and Sodiwe worker number from Excel.
- Weekly email: next week ("Full week" or the exact days) plus the 4 weeks after. Preview and "Send me a test" in Admin → Holidays. The automatic Friday schedule is switched off.
- Sodiwe sync, built on Sodiwe's own Link2Prisma documentation: reads the approved absences, waits for Sodiwe's queue, matches worker numbers to the employee list.
- **Daily sync on a Windows computer** (2 December): a one-line setup in PowerShell installs it, asks for the certificate and the Supabase key (stored encrypted for your Windows user only), tests the connection, previews, and creates a task that runs every day at 11:00 (or as soon as the computer is back on). Each run fetches the latest version of the sync from GitHub, so fixes arrive by themselves. The GitHub nightly schedule is switched off.
- **View the app as a colleague** (4 December): admins pick a group under their name (top right). The menus, the planner and the "Add days off" form then work as for that colleague, with a banner on top. Days off added or changed in that view stay on the page and are never saved; the same checks as the database apply (overlaps, two years ahead). Admin is hidden while viewing; "Back to my admin view" returns.
- **Sodiwe sync status at the top of Admin** (4 December), on every tab: when it last ran, whether it worked, the next run at 11:00, and a warning when there was no sync for more than a day. **Details** opens Admin → Holidays.
- **Bigger calendar, names on hover, click to add** (4 December): every day shows its count ("2 off"; amber when a quarter of the team and at least 3 people are off). Pointing at a day shows everyone's full name without clicking. Freelancers and the French and Austrian team click a day to add days off from that day, or to change their own. Full-time employees who click a day are reminded to request their holiday in Sodiwe ("Don't show this again" turns it off). The calendar is larger, and below 1440 px wide the "who is off" panel moves under it.
- **@paradiesgartenfestival.at** can sign up (8 December), next to @paradisecity.be and @touquetmusicbeach.com. Needs the database update `20261208000000_paradies_garten_domain.sql`.
- **2027 festivals as special days** (8 December): Jazz Middelheim 15–17 May, Paradise City France 11–13 June, Paradise City 2–4 July, Paradies Garten 16–18 July, Doel Festival 23–24 July, Touquet Music Beach 27–29 August. Database update `20261208000100_festivals_2027.sql`.
- **Special days** (4 December): admins add company days or periods in **Admin → Holidays → Special days** (name, first and last day, optional note), like the festival or the group ski trip. Everyone sees them in orange in the calendar (also on weekends), in the hover card and the day panel, and in the weekly email for the weeks it covers. They don't change days off or the working-day counts. Needs the database update `20261204000000_special_days.sql`.
- Half days: freelancers and the French and Austrian team pick one day and "Morning only" or "Afternoon only" (the form now says so when a longer period is picked). Full-time employees' half days come from Sodiwe (up to 4.5 hours on a day) and show as ½.
- **First connection from your computer** (4 December): the certificate was accepted and Sodiwe returned 64 days off for 7 employees, with absence codes 100, 138, 200, 201 and 800.
- **Absence codes:** the sync only copies the codes in `HOLIDAY_CODES` (`scripts/sodiwe-sync.mjs`). You chose to include all five codes in use (4 December). A code Sodiwe starts using later stays out until it's added, so new kinds of absence (like sick leave) don't appear by themselves; the sync reports how many days it skipped because of their code.
- "Test the connection only" option for the Sodiwe sync, which needs nothing but the certificate (and the employer number for the second half).
- The sync handles the certificate's older encryption type, and works without a certificate password.
- This repository is public, so the sync only ever prints **counts** in its logs: never names, email addresses, worker numbers or dates.
- Renamed Sodeco → Sodiwe everywhere people see it.
- Received: Paradise City's employer number in Sodiwe is **29717** (Sodiwe confirmed on 18 November that this is the value for the `Employer` header; it's in `SODIWE_EMPLOYER`). Touquet Music Beach is not in Sodiwe (its colleagues choose the French and Austrian team or freelancers and other).
- Received: Sodiwe's list of employees (8 people at PARADISE CITY BV) with names and worker numbers. It's kept out of this repository because it's personal data; it goes into Admin → Holidays. It has no email addresses, so Claude suggested firstname@paradisecity.be for each, to be checked before pasting.
- Supabase: all database updates run, up to `20261117000000_three_groups.sql` (17 November). The functions deploy had been stuck since 17 November (a new confirmation question in the Supabase CLI); fixed on 4 December, which deployed the 17 November and 4 December function changes.
- Connection tests 17–24 November on `link2prisma.sodeco.info` (the address in the manual): the certificate was accepted, but every request got "404.01 The given Employer is not found". On 25 November Sodiwe gave its own address, `docs.sodiwe.be`; the sync uses it now.
- The connection test now shows step by step where a connection gets stuck (name lookup, port, secure handshake) and from which IP address it came.
- 25 November: from GitHub, port 443 of `docs.sodiwe.be` gives no answer at all (a firewall). 2 December: from your computer, the browser gets Sodiwe's "403 Forbidden" page, so your connection gets through (the 403 is only because a browser doesn't present the certificate).

- **Shared mailbox team-updates@paradisecity.be** (15 December): Consultrix created it, shown as *Paradise City Team*, with Send As and Full Access for you. They didn't allow *Mail.Send* for the whole company, so the app will be locked to this one mailbox in Exchange (FINISH-SETUP part 2). The setup guide was rewritten for this on 21 December.
- **Silae sync for the French team** (29 December). RFN confirmed read access to Silae's API, the payroll file `PARADISECI`, and sent the four French employees' Silae numbers and their absences in 2025–2026. Built since: the sync on GitHub every morning (approved absences, plus requests shown as *requested*; only the absence codes chosen as holidays), Silae numbers on the employee list, a *Silae connection (France)* card and status line, *from Silae* on those days off. Tested against a fake Silae and a fake database (21 tests, also checking the public log never shows names, numbers or dates), and the database update on a local Postgres (24 checks). Silae's terms don't allow AI tools on its API: the sync is plain code in GitHub, and Claude never gets the keys. The employee data from RFN is kept out of this repository. A reply to RFN asking for the keys (and whether they restrict access by IP address) is in your Drafts. The absence codes are matched with RFN's lists of 2025–2026 after the first test, so RFN doesn't need to be asked.
- **Prepared on 21 December** (everything that didn't need your access): the app sends from team-updates@ and links to the planner by itself, so Supabase only needs the three Microsoft values; the Friday schedule is on from 8 January 2027 but waits for your `CRON_SECRET`; the reply to Consultrix is ready in your Outlook Drafts with two IDs to fill in. The team email draft was left as it is, because editing it from here would remove its screenshots.

## Waiting on you

The click-by-click steps for 1–3 are in **[FINISH-SETUP.md](FINISH-SETUP.md)**. Why the email goes this way, and the free and paid alternatives: [How the app sends email: the options](FINISH-SETUP.md#how-the-app-sends-email-the-options).

**Before inviting colleagues, in this order:**

1. **Email from team-updates@paradisecity.be** (FINISH-SETUP parts 1–6): you register the app in Entra, fill in two IDs in the reply to Consultrix that's ready in your Drafts and send it, then three values in Supabase and two tests. Until this is done, "Send me a test" answers *Missing function secret MAIL_FROM*, and colleagues most likely won't get their sign-up confirmation email.
2. **Three database updates** (part 7), if not done yet: special days, @paradiesgartenfestival.at, the 2027 festivals.
3. **Send the team email** (part 8), after item 1. The draft "PCG - Holiday planner & overview" is in the Drafts folder of quinten@paradisecity.be. Add @paradiesgartenfestival.at to its list of addresses, and change "this Friday" to "Friday 8 January".

**When you want:**

4. **The French team's days off from Silae** (FINISH-SETUP part 10): send the reply to RFN in your Drafts and run the database update (both possible now). When RFN has sent the three keys: add them to GitHub, run the test, and Claude sets the absence codes from the history; then put the French employees on the employee list and switch on the sync.
5. **The Friday email, your go** (part 9): the schedule is ready for Fridays from 8 January 2027. Check the recipients in Admin → Holidays (by default everyone with an account plus the employee list, in BCC), then add the same `CRON_SECRET` in Supabase and GitHub. Needs item 1 first.
6. **Replace the legacy Supabase keys** (security clean-up): new keys in Supabase, the website's key in GitHub, and the Sodiwe setup on your computer run again with the new secret key. Claude walks you through it.
7. **Names in capitals** (e.g. "TILLO L."): they come from the employee list. To change them, paste the list again with normal capitalisation in **Admin → Holidays → Add or update employees**.
8. **Renewal reminder** in your calendar for the Microsoft client secret, about 23 months after you create it (part 1, step 9).

**Later, ideas:**

- *PG GF Event: Uberkikz & fumi* (22 May 2027) wasn't added with the festivals. Add it in **Admin → Holidays → Special days** if you want it in the calendar.
- Meeting rooms are paused; switch them back on whenever you want.
- The repository is public. That's fine for the code (no secrets in it, logs only show counts). Make it private only if you prefer; GitHub Pages on a private repository needs a paid GitHub plan.

## Waiting on Sodiwe

Nothing. (Whether the holidays are in Prisma's absence calendar was answered in practice: the sync reads them.)

## Good to know

- The daily sync needs your computer to be on and connected at some point in the day. If it's off at 11:00, the sync runs as soon as it's back. Each run reads the last month again, so a missed day catches up the next time.
- If it's a laptop: on another network (for example at home), Sodiwe's server may not answer. That day's sync then fails and the next one catches up. Admin → Holidays → Sodiwe connection shows the last result.
- Claude can't reach Sodiwe from its own cloud environment, and can't see your computer's logs. If something goes wrong, paste the setup window or the day's log file.
- Everything merged into `main` on GitHub runs on your computer the next day (the sync updates itself). Only merge changes you trust.
- Free Supabase projects pause after about a week without activity (this happened once already). Once the Sodiwe sync runs every day, it keeps the project awake; the Pro plan avoids it entirely.

## Changes

| Pull request | What |
|---|---|
| #3 | Holiday planner, weekly email, Sodiwe sync, FAQ |
| #4 | Weekly email schedule off until the GO |
| #5 | Days off by hand only for freelancers, Sodeco → Sodiwe, meeting rooms paused |
| #6 | Sodiwe connection test, certificate support, counts-only logs, this status file |
| #7 | The 20261026 database update can safely be run twice |
| #8 | Status: employer number and employee list received |
| #9 | Three groups: full-time employee, freelancers and other, French and Austrian team |
| #10 | The Sodiwe sync shows Sodiwe's own reason when it refuses a request |
| #11 | Status: the certificate works, the employer number isn't recognised yet |
| #12 | The Sodiwe sync shows the request number, employer and user Sodiwe recorded when it refuses a request |
| #13 | Status: Sodiwe confirmed 29717; waiting on Sodiwe for the certificate user's access |
| #14 | Status: still "Employer not found" after Sodiwe's fix; passed on to the software supplier |
| #15 | Sodiwe's own address (docs.sodiwe.be); the connection test shows where a connection gets stuck |
| #16 | Daily Sodiwe sync on a Windows computer at 11:00; GitHub's nightly schedule off |
| #17 | Admins can view the app as a colleague of each group; the sync only copies listed absence codes; screen-by-screen setup guide; setup's Supabase key check fixed |
| #18 | Absence codes 100, 138, 200, 201 and 800 are copied from Sodiwe |
| #19 | Sodiwe sync status at the top of Admin, with the next run and a warning after a day without sync |
| #20 | Bigger calendar, a count on every day, names on hover, click a day to add days off (Sodiwe reminder for full-time employees) |
| #21 | Status: the Microsoft 365 email setup is next |
| #22 | Special days (festival, ski trip…) added by admins, in the calendar and the weekly email |
| #23 | Functions deploy fixed: since 17 November the Supabase CLI asked for a confirmation the GitHub run couldn't give, so nothing was deployed (the three-groups change to `admin-users` included) |
| #24 | The app sends email from quinten@paradisecity.be |
| #25 | One step-by-step guide for what's left: docs/FINISH-SETUP.md |
| #26 | @paradiesgartenfestival.at can sign up; the 2027 festivals as special days |
| #27 | Setup guide for sending from team-updates@paradisecity.be |
| #28 | Built-in sender and planner address; the Friday email scheduled from 8 January 2027 |
| #29 | Setup guide: the email options side by side (free, paid, preferred) |
| #30 | The French team's days off from Silae: sync, Silae numbers on the employee list, Silae connection card |

Setup details for every step are in the [README](../README.md).
