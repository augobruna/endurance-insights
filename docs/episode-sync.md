# Episode sync runbook

Instructions for the scheduled Claude agent that keeps the site's episode list
in step with the podcast feed. It runs on the 1st and 15th of each month with no
human involved, so it has to get guest names right on its own and never publish
something it isn't sure of.

## Why this exists

New episodes only reach the site when it is rebuilt. `scripts/fetch-episodes.mjs`
pulls the feed (`https://anchor.fm/s/fd7296f8/podcast/rss`) and derives each
episode's guest name and slug from its title. Titles are free text, so the
derived name is sometimes wrong. The name is part of the URL, so a wrong name
that goes live can only be fixed by moving the URL.

`scripts/check-episodes.mjs` runs inside `npm run build` and fails the build on
a guest name that doesn't look like a plain name, a duplicate slug, or a
published URL that disappeared. That is the safety net; this runbook is about
getting it right before the net is needed.

## Steps

1. Start from an up-to-date `main`.
2. Run:

   ```sh
   npm ci
   node scripts/fetch-episodes.mjs
   ```

3. If `git status` shows no changes under `src/content/` or `public/`, there is
   nothing new. Stop here without opening a PR.
4. For each **new** episode in `src/content/episodes.json` (entries added at the
   top), check the `guest` and `slug` against the episode's `title` and its show
   notes in `public/episodes/<slug>.json`:
   - The guest should be the person's plain name, as they would be searched
     for: no "Dr.", "Ph.D.", job titles or company names. Existing guests follow
     this (Marco Altini holds a PhD and is listed as "Marco Altini").
   - If the title gives only a first name or a nickname ("Kai from
     Cyclometry"), find the full name in the show notes.
   - Check spelling against the show notes and description.
   - The slug is derived from the topic plus the guest's name; it should read
     cleanly.
5. Fix wrong names in `scripts/fetch-episodes.mjs`, never by editing the JSON by
   hand (the next fetch would overwrite it):
   - `GUEST_OVERRIDES`: the parser found a name but it's wrong. Key is the
     kebab-case of the wrong name, e.g. `"dr-thomas-mortelmans-ph-d": "Thomas Mortelmans"`.
   - `GUEST_BY_SLUG_HINT`: the parser found no name. Key is the start of the
     topic slug, e.g. `"the-art-and-science-of-bike-fitting": "Kai Sikorski"`.
   - A host-only episode with no guest goes in `HOSTS_ONLY` in
     `scripts/check-episodes.mjs`.
6. After a fix, delete the new episode's files generated under the old slug
   (`public/episodes/<old-slug>.json` and `public/podcast/<old-slug>.jpg`;
   fetch-episodes doesn't clean up orphans), then re-run step 2.
7. **Never change an existing episode's slug.** If a fix would move a URL that
   is already in `src/content/episodes.json` on `main`, leave that episode
   alone. If a slug has to move anyway, add a redirect stub at
   `public/podcast/<old-slug>/index.html` modelled on
   `public/podcast/how-anyone-can-become-a-great-swimmer-fares-ksebati/index.html`.
8. Run `npm test` and `npm run build`. Both must pass. The build re-runs
   fetch-episodes and the check.
9. Commit everything on a branch named `claude/episode-sync-YYYY-MM-DD`, using
   the commit style in `git log` (`feat(podcast): add <n> episode(s)`), and push.
10. Open a PR against `main` listing each new episode (date, title, guest, URL)
    and each guest-name fix with the reason for it. Then merge it. Merging
    deploys the site.

## When not to merge

Open the PR but leave it unmerged, and say why at the top of the description,
if any of these happen:

- you can't establish a guest's full name with confidence
- the build or tests fail and you can't fix them by correcting guest names
- the feed returned fewer episodes than are already on `main`, or an existing
  episode's slug would change

An open PR is a safe outcome: the site keeps working with the previous list.
