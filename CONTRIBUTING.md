# Helping with Nyasi

Thank you. Fixes, translations and corrections about the law are all welcome. For something large, open an issue first so we can agree on it before you spend time.

## Get it running

You need Node.js 22.13 or newer.

```
npm install
npm test
npm run build
```

Those three need no account and no keys. To open the dashboard you need your own free Clerk keys. See [Set up the login](README.md#set-up-the-login).

## Check a translation

This is the most useful thing you can do without writing code. The button labels in 12 Indian languages are drafts. They are in [public/sdk/strings.js](public/sdk/strings.js), one line for each language, in the order listed at the top of that file. Keep `{company}` and `{choices}` as they are. Say in your pull request that you speak the language well.

## Before you send a change

- Run `npm test` and `npm run build`. GitHub runs both again on your pull request.
- Add a test that fails without your fix.
- Use made-up people and companies only. Never put real personal data in code, tests, screenshots or issues.
- A change to a legal requirement needs the section or rule it comes from. See [docs/LAW.md](docs/LAW.md).
- Never edit a file in `supabase/migrations` that is already there. Add a new one.
- Write what people read in short, plain sentences.

## Licence

You keep the copyright to your work. By sending a change you agree to share it under the licence of the folder it goes into, as listed in the [README](README.md#licence).
