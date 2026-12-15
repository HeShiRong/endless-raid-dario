# Deploying Endless Raid

[Live battlefield](https://endless-raid.true-spool-8420.chatgpt.site/) · [Project overview](../README.md)

The live game runs on a Cloudflare Worker managed by Sites. All visitors see the same battle. Anyone can watch. A player must sign in with ChatGPT to join. One account counts once across tabs. The revival timer continues while the player is away.

## Build and verify

Use Node.js 24.5 or newer. The package has no external runtime dependencies.

```sh
npm test
npm run verify
```

The build bundles the public files and the game server into `dist/server/index.js` and copies the database migrations into `dist/drizzle/`. Verification compares packaged assets against the source files and checks anonymous access. Local builds omit the hosting manifest unless you supply it.

The local server launched by `npm start` uses an in-memory SQLite database and a simulated identity. It is only for local development. The Worker bundle excludes both local adapters.

## Deploy to Sites

1. Use a Sites project with **public viewing** and **ChatGPT sign-in for participation**. The trusted gateway must handle sign-in and sign-out, strip user-supplied identity headers and inject the authenticated subject for each signed-in request. Never expose the Worker on an untrusted route.
2. Use the project's `.openai/hosting.json`. See [the example manifest](../.openai/hosting.example.json) for the required fields. Keep the actual manifest out of Git. The database binding is `DB`. Apply [the migrations](../drizzle/) through the Sites deployment workflow.
3. Run `npm run verify` again. Check that `dist/.openai/hosting.json` belongs to the intended project. Publish the build through Sites. GitHub stores the source code independently of production.
4. Check the signed-out view, then join in two tabs with a single test account. Verify that the battle counts one player, and that signing out removes the player. If the public URL changes, update the social image URL, the OBS source, both QR overlays and the Twitch invitation links.

## Data and operation

The game hashes the site-scoped subject before storing an owner key. It ignores email and full name. The public feed contains hero settings, battle activity and the last 65 skill damage records. Players should avoid putting personal details in hero or skill names.

An expiring simulation lease and revision checks coordinate updates. Clients refresh public state roughly once per second and receive roster and event deltas. Each tab renews presence every 9.5 seconds. Presence expires after 30 seconds without a heartbeat. The simulation advances on requests and skips long gaps when no one is watching.

The 5,000-hero scenario tests game rules. Measure HTTP and database capacity separately before a high-traffic event.

## Credits

The Dario sprite comes from the supplied `dario.codex-pet.zip`. This is an independent fantasy parody. Move names include fictional adaptations and phrases inspired by Dario Amodei's essays *Machines of Loving Grace* and *The Adolescence of Technology*. Font and icon licenses are bundled with the assets.
