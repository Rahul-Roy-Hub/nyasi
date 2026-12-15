# Security

Nyasi holds records about people, so please report weaknesses in private first.

## Report a problem

Open the **Security** tab of this repository on GitHub and choose **Report a vulnerability**. Only the maintainers can see it. Please do not open a public issue.

Tell us what you did, what happened, and what someone could do with it. Use made-up data. Never include real people's details, keys or passwords.

Fixes go into the newest version only, so update before you report.

## What counts

- Seeing or changing another company's data
- Changing or forging consent records without it showing
- Answering for another person in the consent notice or on the request page
- Making the website check read private addresses
- Keys, passwords or personal details showing up in logs, pages or exports

## If you run Nyasi yourself

- Keep `master.key`, or `NYASI_MASTER_KEY`, private and in a different place from your backups.
- Keep `.env.local` out of version control. `.gitignore` already does this.
- Follow [Putting the full Nyasi online](README.md#putting-the-full-nyasi-online) before you open it to the internet.
