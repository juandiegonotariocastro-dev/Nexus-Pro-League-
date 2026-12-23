# NEXUS PRO LEAGUE — deployment and release notes

## Active application architecture

- The current web application is the static frontend deployed through Netlify.
- The frontend connects directly to the existing Supabase project through its public client key and Row Level Security.
- The application source does not call the legacy Cloudflare Worker API; the active navigation, league hub, Newsroom, Scouting, Calendar, Cards and notifications use Supabase.
- Keep the existing Supabase project as the only application database. Do not create a staging project or paid resources.

## Legacy Cloudflare Worker

The Cloudflare Worker named `nexus-pro-league` is a legacy application/API. Its source in `src/index.js` still serves a bundled older HTML application and uses a D1 binding named `DB`. It is not the current Netlify frontend and must not be pointed at Supabase by changing only the binding.

Cloudflare's branch-preview build currently fails because its preview build injects a `<REPLACE_ME>` D1 identifier and requires a preview-safe D1 database. Do not bind the preview to the live D1 database and do not create another database just to silence that warning. The existing deployed Worker should remain untouched until a separately reviewed migration or retirement plan is approved.

## Current release candidate

- Branch: `feature/nexus-platform-completion`
- Pull request: #8 (draft; do not merge until role and end-to-end QA is complete).
- Netlify Deploy Preview: https://deploy-preview-8--glittering-granita-052ca8.netlify.app
- Database: existing Supabase project only; preview is connected to real data.

## Required release gates

1. Static CI must pass, including JavaScript syntax, whitespace and checks that both `nexus-leagues.js` and `nexus-modules.js` are loaded by `index.html`.
2. Review the preview read-only before testing any action that writes to Supabase.
3. Run authenticated end-to-end tests for visitor, player, team director and administrator using approved test accounts. Never use real-user data as test fixtures.
4. Confirm team creation preserves the player's account identity while granting DT permissions for that team.
5. Test registration, fixture generation, match reporting, standings, playoffs, champion recording, Newsroom, Scouting, Calendar, Cards, notifications and administration.
6. Check mobile and desktop navigation and access control.
7. Review the four pending module logos only after functional QA, as requested.
8. Merge and production deployment require explicit approval after the release gates pass.
