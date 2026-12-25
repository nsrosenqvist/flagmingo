# Releasing https://flagmingo.app

The site is one Cloudflare Worker, `flagmingo`: the web app's build as static assets, and a small API. The Android app is that same build in
an APK. A push to `main` releases nothing. GitHub's workflow does, when a person starts it: the site, then the app. The first release of the site
is made by hand on the owner's machine, and so is one in an emergency. Why it is set up this way: `docs/adr/0006-hosting-and-releases.md` and
`docs/adr/0008-releases-from-github.md`.

| Script | What it does |
| --- | --- |
| `.github/workflows/release.yml` | A release from GitHub. Its steps are `pick.ts` (which commit, and is the app built), `ci.ts` (the site), `apk.ts` (the check of the signed app) and `publish.ts` (the tag, and the release on GitHub with the app). |
| `release.ts` | By hand, a dry run: every check, a fresh build, and what would be released. Nothing is uploaded. |
| `release.ts --deploy` | The same, then puts it live, checks the site, records the release as a git tag, and prints how to roll back. |
| `smoke.ts <origin> [--dist <folder>]` | Whether a site serves a build (`apps/web/dist`, or the folder), whole and unchanged, with its headers and nothing added. |

Both ways go through `site.ts`: the same target, the same refusals of a build, the same question of whose Worker it is, the same check of the
live site.

## A release from GitHub

**Actions** > **Release** > **Run workflow**, or:

```sh
gh workflow run release.yml                       # main's newest commit with green CI
gh workflow run release.yml -f commit=<sha>       # another one: of main, with green CI
gh workflow run release.yml -f apk=true           # with the Android app, even if nothing in it changed
```

1. **The commit** is picked, and the run's page says what it changes. A named commit that isn't on `main`, or whose CI isn't green, is refused.
2. **The end-to-end suite** runs on it, on a desktop's and a phone's screen.
3. **The site** is built and held to what a release by hand refuses, and goes live as a new version of the Worker. The live site is then
   checked. The page of the run has the command to roll back.
4. **The tag** `web-<date>-<time>-<commit>`, also when the check of the live site found something. The run is red then: "When the check fails".
5. **The Android app**, only if the site passed, and only if something it is built from changed since the last one (`isAppInput` in `pick.ts`).
   It is refused unless it is signed with the key in `RELEASE_CERTIFICATE` (`apk.ts`) and the last one's, has a higher version code, asks for no permission beyond
   `apps/web/android/permissions.allow.json`, and holds no test hooks. It is also with the run for 30 days, with the bundle
   (`.aab`) that Google Play will want. Nothing is sent to Google Play.
6. **The release on GitHub**, on that tag, if the site passed and the app is there or wasn't to be built. Its text lists the commits since the
   release before it. With a new app it has `flagmingo.apk` and `flagmingo.json`, which says what the app is, and is marked as the latest: so
   <https://github.com/nsrosenqvist/flagmingo/releases/latest/download/flagmingo.apk> is always the newest app. Without one it has no files, isn't the
   latest, and says which release has the current app.

- **It replaces a version of our Worker and does nothing else.** It stops when the account has no Worker `flagmingo` yet, one that no release
  made, or one that serves two versions at once. It never touches a hostname: that is the by-hand release's.
- **A step failed** and nothing in the code is wrong (a download, GitHub itself)? **Re-run failed jobs** goes on with the same commit. If that is
  live already, it uploads nothing and only checks the site and goes on. Putting the site live is refused once something newer was released, by a
  later run or by hand. A run whose site went live has only the app and the release on GitHub left to do. Its app is refused once any later run
  released something, with an app or without: that one may have taken back what is in it, or phones may have a newer app. Start a new release
  then. Without an app the old run ends green and makes no release, since the later one's text lists its changes.
- **After a release by hand, don't re-run an older run**: GitHub doesn't know of that release, so the run could hand out an app that the release
  took back. The same goes for a later run whose tag GitHub refused, until you make the tag.
- **Version codes** are 100 and the run's number. An old run started again as a whole would give the app a lower one than phones have, so it is
  refused before the site is touched. Its app alone, by "Re-run failed jobs", is held to the runs that the tags name by then, before
  the upload and again before it is published (`publish.ts`). The number starts over if `release.yml` is ever renamed: raise `FIRST_VERSION_CODE` in `pick.ts` then.
- **One at a time**: a release started while one runs waits for it. A third one replaces the one that waits. **Don't release by hand while a run is
  going**: neither knows of the other.
- **Don't cancel a run while it puts the site live.** During the check after it, canceling is safe, and the release should still be recorded: look
  for its tag.
- **"GitHub refused the tag"**: GitHub may not let a workflow tag a commit that itself changes a workflow. The site is live. Run the command in
  the message.
- **A release on GitHub is a draft until its files are there**, which only you see. If a run fails in between, "Re-run failed jobs" finishes that
  same release. Once it is published nothing changes it, so **Settings** > **General** > **Releases** may have immutable releases on. A draft
  that was never finished can be deleted.
- **Don't change or delete the files of the newest release with an app**: the next run compares the app with them, and refuses what doesn't fit
  together. To take a bad app back, release a mended one: phones don't go back to a lower version. If you delete a release, the one before it
  counts, and **its tag must stay**: the tag keeps an older run from handing out a lower version.
- **"Couldn't make the release … Not Found"**: this may be GitHub refusing the workflow a release while `main`'s newest commit changes a workflow. The
  message says what to do; the site and its tag are right already.
- **To switch releases off**: set the variable `DEPLOY_ENABLED` to anything but `true`. A run then ends at once, with every job skipped.

## A release by hand

For the first release, and for when GitHub or the workflow can't. After releases from GitHub, run `git fetch --tags` first, so that it can say
what changes since. Without their tags it works too: it knows the Worker for ours by the message each release writes on its version.

```sh
node scripts/release/release.ts                                      # look at what it says
CLOUDFLARE_ACCOUNT_ID=<the account's id> node scripts/release/release.ts --deploy
```

- **Not while a run of the workflow is going.** Look under **Actions** first.
- **It refuses** off `main`; with a tree that isn't clean (an untracked file counts); when `pnpm check` fails for this very commit; when the
  build holds the e2e suite's hooks, or passes the free plan's limits (`FREE_PLAN` in `build.ts`). It runs `pnpm check` through heavyq, once a
  commit. It doesn't trust `batch.sh`'s status files, since a batch can be merged unchecked and `main` gets commits outside one. The
  end-to-end suite isn't part of it: run it first (skill `flags-e2e`).
- **It works in a worktree of its own**, at the commit `main` was at when it began, so merging and building in the main checkout go on
  meanwhile and change nothing in it. The worktree goes when the release ends, also by a refusal or Ctrl-C; one that a killed release left
  goes when the next begins. `~/.cache/flags-coord/release` keeps the logs, a mark for each commit whose checks passed, and in `live-build`
  the build that was last put live. One release runs at a time: a second refuses while one runs, or while a step of a killed one still does.
- **It can't reach anything but Flagmingo.** Another project runs in the same account. Before uploading it reads the config as wrangler
  resolves it, and stops unless the environment is `production`, the Worker `flagmingo` and the only address `flagmingo.app`; it stops at any
  binding or feature it doesn't know, and where the account already has a Worker `flagmingo` that no release made (`target.ts`). Where no
  release is tagged it also stops if flagmingo.app leads anywhere in DNS, unless our site answers there or Cloudflare says that our Worker holds
  the name: a site that is down doesn't stop the release that mends it. What Cloudflare and DNS say it asks again right before the upload.
- **`--deploy` needs a terminal.** Without one, wrangler answers its own questions with yes. **If wrangler asks whether to take a hostname
  or a DNS record over from something else, answer `n`** (Enter means yes) and find out what holds it. Told no at
  "Would you like to continue?", the script says that nothing went live and records nothing.
- **When it says that it's unknown whether the release went live**, it is: wrangler failed, was told no at a question it writes nothing about,
  or left a record the script can't read. Open the site, and run the command it prints for what the Worker serves. Nothing is recorded; if
  the new version is live and right, release again to record it, or roll back.
- **The record** is an annotated tag, `web-<date>-<time>-<commit>`, on this machine only, and stays there. **Never push a tag whose
  commit isn't on the public `main`, and never `git push --tags`**: a tag publishes its commit with all the history behind it. The first release's
  is of the time before the repository was public. The pre-push hook refuses such a tag, and a branch whose history isn't the
  public one's (`scripts/git-hooks/pushGuard.ts`). Nothing needs it on
  GitHub: the workflow knows the Worker by its version's message, and tags its own releases. A release by hand makes none on GitHub: the next
  run's lists its commits too.

### Rolling back

The release prints the command, with the version that was live before it. By hand:

```sh
CLOUDFLARE_ACCOUNT_ID=<the account's id> pnpm --filter @flags/api exec wrangler versions list --name flagmingo --env production
CLOUDFLARE_ACCOUNT_ID=<the account's id> pnpm --filter @flags/api exec wrangler rollback <version id> --name flagmingo --env production
```

Always with the account's id, so that a login with several accounts can't pick another, and with `--name flagmingo`, so that it can't mean
another Worker of the account. A player who has the new version gets the old one as they would any release: the next time the app is opened,
or goes out of sight with no game open.

### When the check fails

The release is live and recorded all the same, by hand and from GitHub alike. Each line names the address and what is wrong; a header
Cloudflare added comes with the setting to turn off (below). Fix the setting and check again, or roll back. **To check again after a release from
GitHub: Re-run failed jobs**, which uploads nothing while that release is live. **Not once you have rolled back: it would put the bad commit live
again.** Fix it on `main` and start a new release. After one by hand, the script prints the command, which compares the
site with the build that was put live, not with whatever `apps/web/dist` holds by then:

```sh
node scripts/release/smoke.ts https://flagmingo.app --dist ~/.cache/flags-coord/release/live-build
```

`no answer` right after the first release can be the certificate, which takes some minutes, or this machine still remembering that the name
had no address: run the check again later before looking further.

### Trying it on this machine

```sh
pnpm --filter @flags/web build
pnpm --filter @flags/api exec wrangler dev --env production --port 8887
node scripts/release/smoke.ts http://localhost:8887
```

## The owner's checklist, before the first release

Each setting below belongs to a domain. **Select flagmingo.app first, and check that its name is at the top of the page.**

Don't change anything that belongs to the **account**: another project runs there. That means the Workers plan, **Workers & Pages** settings
of any other Worker, the account's `workers.dev` name, members, and **Configurations**.

### 1. The account

- [x] flagmingo.app is listed under **Domains**, as **Active**. The Worker has to be in the same account as its domain.
- [x] Copy the account's id: **Search** (Ctrl K), then `Copy account ID`. It goes in `CLOUDFLARE_ACCOUNT_ID` when releasing, never in a file here.
- [x] Log wrangler in: `pnpm --filter @flags/api exec wrangler login`, then `… wrangler whoami` shows the account. If wrangler is logged in for
  the other project already, that login does.

The Workers plan is the account's. On a free account the limits are 100,000 requests a day to the Worker's code and 10 ms of CPU each; on one
with the paid plan, Flagmingo runs under that. Either way the game itself is static files, which are free and unlimited. Only `/api/…` and
addresses that no file has run code.

### 2. What Cloudflare may add to our pages

Done on 2026-12-25. Do this **before** the first release: a browser remembers the address for network error reports, and keeps using it after the setting is off.

| Setting of flagmingo.app | Where | Set to | On a new free domain |
| --- | --- | --- | --- |
| Web Analytics (RUM) | **Web Analytics**, in the domain's own menu, then **Manage RUM Settings** | **Disable** | On, leaving out visitors from the EU |
| Network Error Logging | **Network** > **Network Error Logging Monitoring** | Off | On |
| Email Address Obfuscation | **Security** > **Settings**, filter **Client-side abuse** | Off | On |
| Continuous script monitoring | **Security** > **Settings**, filter **Client-side abuse** | Off | Docs don't say |
| Speed Brain | **Speed** > **Settings** > **Content Optimization** | Off | On |
| Rocket Loader | **Speed** > **Settings** > **Content Optimization** | Off | Docs don't say |
| Bot Fight Mode | **Security** > **Settings**, filter **Bot traffic** | Off | Docs don't say |
| Precursor | **Security** > **Settings**, filter **Bot traffic** | **Off** | Docs don't say |
| AI Labyrinth | **Security** > **Settings**, filter **Bot traffic** | Off | Docs don't say |
| Bot Preference Sync (managed robots.txt) | **Security** > **Settings**, filter **Bot traffic**, then **AI Crawler and Agent access policies** | Off | Off |
| Under Attack Mode | The domain's **Overview** > **Quick Actions** | Off | Off, unless turned on |

- [x] The ten above Bot Preference Sync are as in the table. If Web Analytics isn't set up for the domain, choose **Exclude EU** to get
  to its settings, then **Disable**: Cloudflare says it won't turn itself on again after that.
- [ ] Bot Preference Sync is Off: it joined the table after the others were checked (below).
- [x] No tool is set up for flagmingo.app: the account's **Delivery & performance** > **Web tag management** lists Zaraz, Consent Management and
  Google tag gateway as **Inactive** for it.
- [x] Off as well: **Share site and page insights**, which shares a site's figures with others.

Web Analytics can also be opened from the account's menu, where every site is listed: change flagmingo.app's alone.

**Bot Preference Sync**, once on and with a crawler policy set to block, writes Cloudflare's own rules before our `robots.txt`
(developers.cloudflare.com, "Managed robots.txt", read 2026-12-25). The smoke check compares `robots.txt` with the build's, byte for byte,
and finds them.

**Browser Integrity Check** is on by default too and can stay: it turns away clients with a strange user agent, and adds nothing to a page.

### 3. HTTPS and www

- [x] **SSL/TLS** > **Edge Certificates** > **Always Use HTTPS**: on.
- [x] **DNS** > **Records** > **Add record**: type `AAAA`, name `www`, address `100::`, **Proxied**. It is a placeholder: nothing is there, and
  Cloudflare answers for it. Add nothing for flagmingo.app itself, since the release makes that record.
- [x] **Rules** > **Overview** > **Create rule** > **Redirect Rule**. Name: `www to flagmingo.app`. **Wildcard pattern**, request URL
  `http*://www.flagmingo.app/*`, target URL `https://flagmingo.app/${2}`, status code `301`, **Preserve query string** on. **Deploy**.

### 4. Email and DNSSEC

The domain sends and receives no email, and says so. Set on 2026-12-25; before it is used for email, these records have to change first.

- [x] **DNS** > **Settings** > **Email Security** > **Configure** > *Your domain is not used to send email*: `v=spf1 -all`, an empty key for
  `*._domainkey`, and `_dmarc` with `p=reject; sp=reject; adkim=s; aspf=s`.
- [x] **DNS** > **Records**: an `MX` for `@` with the mail server `.` and priority 0, which means no mail server.
- [x] **DNS** > **Settings** > **DNSSEC**: enabled. The domain is registered at Cloudflare, which adds the DS record itself.
- [x] `dig +short DS flagmingo.app` answers.

### 5. After the first release

- [x] The release's last line says that the site serves this build, with nothing added.
- [x] `curl -sI http://flagmingo.app` and `curl -sI https://www.flagmingo.app/x` answer `301`, to `https://flagmingo.app/` and
  `https://flagmingo.app/x`.
- [x] `curl -s -o /dev/null -D - -H 'Accept-Encoding: br' https://flagmingo.app$(curl -s https://flagmingo.app | grep -o '/assets/[^"]*\.js' | head -1)`
  has `content-encoding: br`: the code is sent compressed.
- [ ] On an **iPhone** and an **iPad** in Safari: open the site, **Share** > **Add to Home Screen**, open it from there, and play a round with
  sound. Then turn on Airplane Mode, close it, and play another.
- [ ] The same on an **Android phone** in Chrome: the menu, then **Add to Home screen** or **Install app**. The app from the APK is another
  app and stays beside it. Seen on an Android 15 emulator on 2026-12-25: the icon, a window of its own without the address bar, and a whole round
  in airplane mode after a cold start. Left for a real phone: the sound, and the installation where the Play Store is.
- [ ] After a day: **Workers & Pages** > **flagmingo** > **Metrics** shows few requests to the Worker. The game isn't there, since static
  files don't run code.

### What only the settings can prove

Web Analytics leaves visitors from the EU out by default, so a check from the EU sees a clean page even where it is on for everyone else.
The workflow's check runs on GitHub's machines, mostly in the United States, and would see it.
The page asks Cloudflare not to change it (`no-transform`, in `apps/web/public/_headers`), and its content policy stops a script from any other
host, but the setting is what to rely on: look at it, not only at the check.

## The owner's checklist for the workflow

Once, in this order. The secrets go straight from where they are made to GitHub: not into a file here, a chat or a command line.

### 1. The environment `production`, before any secret

- [x] The repository is **public**. GitHub's free plan has an environment's secrets and its limit to `main` for public repositories only.
- [x] On GitHub: **Settings** > **Environments** > **New environment**, `production`, **Configure environment**.
- [x] **Deployment branches and tags** > **Selected branches and tags** > **Add deployment branch or tag rule**: ref type **Branch**, name `main`.
- [x] The environment's page says that one branch can deploy, `main`. Only then add a secret.

The order matters: GitHub makes an environment that something names and isn't there, open to every branch, and a secret in it would be too.

### 2. The first release of the site

- [x] It was made by hand (above), on 2026-12-25. Cloudflare gives a token access to one Worker only once that Worker exists, and the workflow refuses until then.

Its tag stays on the owner's machine: never push it ("The record", above). The workflow makes the first public one.

### 3. Cloudflare's token

- [x] In Cloudflare: **Manage account** > **Account API tokens** > **Create token** > **Start from scratch**. Name: `flagmingo release (GitHub)`.
- [x] One policy: scope **Specified Workers**, the Worker **flagmingo** and no other; permission **Individual Workers**: **Editor**. No second policy.
- [ ] **Token expiration**: 1 year. Put the date in your calendar.
- [x] **Review token**: it names one Worker, and no domain. Then **Create token**, and copy it.
- [x] `gh secret set CLOUDFLARE_API_TOKEN --env production`, and paste it where it asks. It isn't shown, and isn't in the shell's history.
- [x] `gh secret set CLOUDFLARE_ACCOUNT_ID --env production`, and paste the account's id. As a secret it is masked in the run's log, which anyone can read; a
  variable isn't.

Don't take the template **Edit Cloudflare Workers**: it reaches every Worker of the account, and its storage.

**What this token can do.** Change the Worker `flagmingo`: its code, its files, its settings. **What it can't:** open, change or delete another
Worker, make a new one, or touch any domain's settings, DNS or addresses, flagmingo.app's included. **What it can still reach:** a Worker may be
connected to the account's databases and storage by whoever may edit it, with no right to those themselves. So somebody who stole the token,
and knew the name or id of the other project's database or bucket, could put up a version of `flagmingo` that reads or changes it. The release
refuses any such connection, but a thief wouldn't use the release. Only a Cloudflare account of its own for Flagmingo closes that. If the token
may have leaked: delete it in Cloudflare first, then look at `wrangler versions list` ("Rolling back").

### 4. The Android key

- [x] In a folder outside any repository:

  ```sh
  keytool -genkeypair -storetype PKCS12 -keystore flagmingo-release.p12 -alias flagmingo -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Flagmingo"
  ```

  It asks for a password: a long one, from your password manager. The alias must be `flagmingo`. What `-dname` says is in every APK for anyone to read.
- [ ] **Back up the file and the password**, in two places that don't fail together, such as the password manager and an offline disk. GitHub
  never shows a secret again, so it is no backup. **Without the key no phone can update the app**: everyone would have to uninstall it, lose
  what it saved, and install another. Nobody can make the key again. On Google Play it can be the upload key, which Google can replace.
- [ ] Open the backup once: `keytool -list -v -keystore <the copy>` asks for the password and names `flagmingo`.
- [x] It also prints a line `SHA256: AB:CD:…`, the key's public fingerprint. Put that in `RELEASE_CERTIFICATE` in `scripts/release/apk.ts`, committed
  and pushed before the first release: while it is empty no APK is handed out, and after that none of another key. The fingerprint is public:
  every APK carries it.
- [x] `base64 -w0 flagmingo-release.p12 | gh secret set ANDROID_KEYSTORE_BASE64 --env production`
- [x] `gh secret set ANDROID_KEYSTORE_PASSWORD --env production`, and paste it where it asks.

### 5. Switch it on

- [x] `gh variable set DEPLOY_ENABLED --body true`
- [x] **Actions** > **Release** > **Run workflow**. The first one went through on 2026-12-25. What it showed, and what is still to be seen:
  `docs/adr/0008-releases-from-github.md`, "What the first run showed".

### 6. Phones with an earlier APK

- [ ] Each phone with an APK made by hand (the debug builds, version codes under 100) must **uninstall it once**, then install the new one: Android
  refuses an update signed with another key. **That deletes the saved progress and settings on that phone.** Every release after that installs over
  the last.
