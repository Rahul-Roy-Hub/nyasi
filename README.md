<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-dark.svg">
    <img alt="Nyasi" src="docs/brand/logo.svg" height="56">
  </picture>
</h1>

Nyasi (न्यासी, "trustee") is a set of tools that helps a small Indian startup get ready for the Digital Personal Data Protection Act, 2023 and its Rules, 2025. It costs nothing to run on your own computer. Logins go through [Clerk](https://clerk.com), which is free for up to 50,000 users. Your data stays on that computer, or goes into your own [Supabase](https://supabase.com) database if you connect one. The name is close to the law's own word for a company that holds personal data: a Data Fiduciary.

| Part | What it does |
|---|---|
| Website check | Reads a few public pages of your site and shows what is missing: trackers, notice, privacy page, forms, rights |
| Scanner | Reads schemas and code, lists where personal data lives, which vendors get it, and what looks risky |
| Consent SDK | A notice for websites and WebViews. Holds trackers back until someone agrees. Signed, append-only log |
| Data requests | A public page for access, correction, deletion, complaints and nominations, plus a checklist and drafted reply for you |
| Breach workflow | 72-hour clock, the CERT-In step, drafts of all three reports, and a practice mode |
| Readiness report | A private link or PDF for investors and buyers |

This is software, not legal advice. [docs/LAW.md](docs/LAW.md) lists what each requirement is based on and what still needs a lawyer.

## Get the code

You need [Node.js](https://nodejs.org) 22.13 or newer. Nyasi was built and tested on Node 24.

```
git clone https://github.com/Rahul-Roy-Hub/nyasi.git
cd nyasi
npm install
```

## Set up the login

Nyasi needs two keys from a Clerk app. Make one for free at [dashboard.clerk.com](https://dashboard.clerk.com), open its API keys page, copy `.env.example` to a new file called `.env.local` in this folder, and put the keys there:

```
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
```

Run `npm run build` again whenever you change the first one. Never share the second, and keep the file out of version control. `.gitignore` already leaves it out.

## Try the demo

```
npm run demo
```

- Dashboard: http://localhost:4100. Create an account, or log in. Everyone who does can see the made-up company.
- A small shop that uses the consent notice: http://localhost:4200

All the people and companies in the demo are made up. They stay in `data/demo` on this computer, even when Supabase is connected. `npm run demo -- --fresh` starts it over.

## Keep the data in Supabase

Skip this to try things out. Without it, Nyasi keeps everything in a small Postgres database of its own, in the `data` folder.

1. Make a free project at [supabase.com](https://supabase.com/dashboard). Choose the region **South Asia (Mumbai)**. On a free account you may first have to click "Need a specific region?" under the list. If it says that needs the Pro plan, choose **APAC**, and Supabase picks the place. The address in step 2 shows which: `ap-south-1` is Mumbai and `ap-southeast-1` is Singapore. A project keeps its region for good, but you can move to a new project later with `npm run backup` and `npm run restore`. Let Supabase generate the password, so it has only letters and numbers.
2. In the project, press **Connect**, choose **Session pooler**, and copy the address. Add it to `.env.local` without the password, and the password on its own line:

   ```
   DATABASE_URL=postgresql://postgres.yourproject@aws-0-yourregion.pooler.supabase.com:5432/postgres
   DATABASE_PASSWORD=
   ```
3. Create the tables. The dry run lists what would happen and changes nothing.

   ```
   npx supabase login
   npx supabase link --project-ref yourproject
   npx supabase db push --dry-run
   npx supabase db push
   ```

Run `npx supabase db push` again after updating Nyasi. The tables are in a schema called `nyasi`, which Supabase's public web API does not serve, and every table is also locked against it. Only Nyasi's server reads them.

The free plan holds 500 MB, makes no backups, and pauses a project after a week without use. Run `npm run backup` regularly.

## Use it for your company

```
npm run build
npm start
```

Open http://localhost:4100 and create an account. Then:

1. **Website check.** Enter your address. Nyasi reads your home page and a few linked pages, then lists what it found, what it did not find and what it could not see. One click adds the outside services it found to your vendors. The result of your own site also counts on the Overview and in the report: it can reveal a gap, but it never marks a requirement as in place.
2. **Data map.** Run `npm run scan -- C:\path\to\your\project` and add the `nyasi-scan.json` it saves. Scan each repository separately. The scanner understands SQL, Prisma, Django, SQLAlchemy, Rails, Laravel, Mongoose, Sequelize, Drizzle and TypeORM. For anything else, export your column list and pass it with `--columns`. It never reads the rows in your database.
3. **Consent.** Describe each purpose, publish the notice, and copy the script tag from the Install page.
4. **Settings.** Add your privacy contact. Link your website to your request page.
5. **Breaches.** Run one practice breach with your team.
6. **Readiness report.** Answer the security questions, then share the link.

## Settings for the server

Put these in `.env.local`, or in a file called `.env`, in this folder. All are optional.

| Name | What it does | Default |
|---|---|---|
| `BASE_URL` | The public address, such as `https://privacy.yourcompany.in` | `http://localhost:4100` |
| `DATABASE_URL` | Your Supabase address, without the password | None. The database is kept in `DATA_DIR` |
| `DATABASE_PASSWORD` | Your Supabase database password | None |
| `DATA_DIR` | Where the master key is kept, and the database if you have no `DATABASE_URL` | `data` |
| `NYASI_MASTER_KEY` | 32 or more random characters. Signs the consent log | Made for you in `data/master.key` |
| `SMTP_URL` | Your mail account, such as `smtps://user:password@smtp.example.com:465` | None. Emails wait in the outbox for you to send |
| `MAIL_FROM` | The sender, such as `Privacy <privacy@yourcompany.in>` | `privacy@localhost` |
| `ALLOW_SIGNUP` | Set to `false` once your company exists. Nobody can then add another | `true` |
| `TRUST_PROXY` | Set to `true` behind a proxy, so limits count real visitors | `false` |
| `PUBLIC_SITE` | `true` shows only the home page and the website check, for anyone | `true` on Vercel, `false` elsewhere |

Write `@` as `%40` inside `SMTP_URL`. Many mailboxes you already pay for or use for free offer SMTP with an app password.

## Show it on Vercel

On [Vercel](https://vercel.com), Nyasi becomes a small public site by itself: the home page and the website check, for anyone to try. It has no logins and no database, so there are no keys to add.

1. In Vercel, choose **Add New**, then **Project**, and import your copy of this repository.
2. Leave every setting as it is and choose **Deploy**.

- It saves nothing. The website check counts visitors and websites in memory, so that nobody can use it to flood a site: 10 checks an hour for one visitor, 6 for one website. Vercel may run several copies, and each one counts for itself. If someone still misuses it, add a rate limit for `/check` in Vercel's firewall.
- It runs in Mumbai, set in `vercel.json`.
- Vercel's free plan is for personal and non-commercial use. Read its [terms](https://vercel.com/legal/terms) before you use it for a business.
- To try this version on your own computer, set `PUBLIC_SITE=true`, build, and start Nyasi. `PUBLIC_SITE=false` turns it off on Vercel.

## Putting the full Nyasi online

- Use a host that keeps Node running. Serverless hosts such as Vercel stop it between visits, so waiting emails and the daily clean-up would not run.
- If the host does not keep files, use Supabase and set `NYASI_MASTER_KEY` to the text in your `master.key`.
- Run one copy of Nyasi at a time. The limits on calls from one address are counted inside it.
- Put it behind a proxy with HTTPS, such as Caddy or nginx, and pass the original `Host` header. `npm start` listens on this computer only. If your host needs more, run `npm start -- -H 0.0.0.0`.
- Set `BASE_URL`, `TRUST_PROXY=true` and `ALLOW_SIGNUP=false`.
- Use the live keys from Clerk (`pk_live_` and `sk_live_`), then build again. Clerk gives you those once you add a domain you own. The `pk_test_` keys are for trying things out and allow 100 users.
- Back up with `npm run backup`. It works for both kinds of database, and `npm run restore -- <file>` fills an empty one from it. With Supabase, Nyasi can keep running. Without it, stop Nyasi first. The file holds personal data, so keep it somewhere safe.
- Keep `master.key` in a separate place. If you lose it, old consent records can no longer be checked and backups cannot be restored. If someone steals it, they can forge new records.

People reset their own password from the login page, and change their email or password under Settings, Login.

## For your developers

The Install page in the dashboard shows each call with your own keys filled in.

| Call | Key | Use |
|---|---|---|
| `GET /v1/notice?key=` | Public | The live notice |
| `POST /v1/consent` | Public, or secret from your server | Record choices. Returns a signed receipt |
| `POST /v1/identify`, `POST /v1/state` | Public plus a signature | Link choices to a signed-in user |
| `POST /v1/check` | Secret | May I use this person's data for this purpose now? |
| `GET /v1/changes?after=` | Secret | New choices, so you can pass withdrawals to vendors |
| `POST /v1/requests` | Secret | File a data request from inside your app |
| `POST /v1/scans` | Secret | Send a scan from CI: `npm run scan -- . --push https://privacy.yourcompany.in` with `NYASI_SECRET_KEY` set |

To let people change their mind from an email or another page, link to your site with `#nyasi-choices` at the end. The consent notice then opens by itself.

`npm run scan -- . --ci` fails the build when a high-severity problem is found. Add `nyasi-ignore` in a comment to silence one line.

| Folder | Contents |
|---|---|
| `app/` | Next.js pages, actions and API routes |
| `components/` | The pieces the pages are built from. `components/ui/` holds the [shadcn/ui](https://ui.shadcn.com) components |
| `lib/` | The core: consent log, data map, requests, breaches, readiness, mail. No framework |
| `law/` | Every requirement and its citation, in one file |
| `scanner/` | The command-line scanner. No dependencies |
| `public/sdk/` | The consent notice, and `client.js` for building your own screen |
| `supabase/` | The files that set up the database |
| `docs/` | `LAW.md`, what each requirement is based on, and `brand/`, the logo and icon |
| `test/` | Run with `npm test`. GitHub runs them on every change, from `.github/workflows` |

## What it is built with

| Layer | Used here |
|---|---|
| Screens | Next.js, React, Tailwind CSS and shadcn/ui (the version built on Base UI) |
| Server | The same Next.js app, running on Node.js |
| Database | Postgres: your [Supabase](https://supabase.com) project, or [PGlite](https://pglite.dev), a small Postgres that runs inside Nyasi. Both are set up from `supabase/migrations` |
| Login | [Clerk](https://clerk.com): email and password, a code by email, or Google. It keeps names, emails and passwords of people who log in, in the United States. The database holds only their Clerk ID, name and email |
| Email | Your own mail account over SMTP, or sent by hand from the outbox |

All of it is free. All of it is open source, apart from the Clerk service itself. Clerk and Supabase have free plans with limits.

Colours and fonts are set at the top of `app/globals.css`, for light and dark. To add another component, run `npx shadcn@latest add <name>`. Components here may not use `style` attributes in the first page load: the security header in `proxy.js` blocks them in the built version, apart from three it lists.

Clerk loads on the login pages and the dashboard only, and those pages carry slightly wider security rules. The request pages, shared reports and consent notice never contact it, so your customers' visits do not reach Clerk.

## What it does not do

- **Seeing your whole site.** The website check reads what the server sends, without running the page. Anything built in the browser, or behind a login, is shown as "could not check". It also cannot tell when a tracker behind a cookie banner starts. It opens public addresses only, on the usual ports, and never sends a form.
- **Parents' consent.** If under-18s use your product, the Act needs a parent's verified consent. The kit tracks this as a question. It does not do the checking.
- **Reviewed translations.** The button labels come as drafts in 12 Indian languages. Have a fluent speaker check each one you publish. The other 10 scheduled languages show English buttons until you add them.
- **Acting on withdrawal by itself.** Your own code has to ask `/v1/check` or read `/v1/changes`.
- **Deleting data for you.** It writes the query and reminds you of the date. You run it.
- **Team accounts and billing.** There is one login per company.

## Help with it

Fixes and translations are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) says how. Report security problems in private, as [SECURITY.md](SECURITY.md) explains.

## Licence

| Part | Licence | What that means |
|---|---|---|
| Nyasi itself | [AGPL-3.0](LICENSE) | Use it and change it for free. If others use your changed version, over the internet too, give them its source code: put its address in `SOURCE` in `components/kit.js`, and every page links to it |
| The consent notice, in `public/sdk/` | [MIT](public/sdk/LICENSE) | Put it in any website or app, open or closed |
| The scanner, in `scanner/` | [MIT](scanner/LICENSE) | Use it in any project, open or closed |
| The [shadcn/ui](https://ui.shadcn.com) components, in `components/ui/`, `hooks/` and `app/shadcn.css` | [MIT](components/ui/LICENSE) | Made by shadcn, not by us |

Adding the consent notice to your site, or calling Nyasi from your own server, does not put your code under the AGPL.
