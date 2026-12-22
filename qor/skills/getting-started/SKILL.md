---
name: getting-started
description: Orient a user to Qor through the Qor MCP and build their organisation's Getting started page - what Qor can see and do, what their organisation has in Qor, its latest updates, prompts for each briefing type they have (generated from their own briefings), and the other briefing types Qor offers that they could create. Use whenever someone has just connected Qor, asks how to get started, what Qor or the Qor MCP can do, whether it's working, what briefings they have, an overview, onboarding, tour or welcome page, or example prompts for Qor, e.g. "I've just connected Qor", "show me what I can do with Qor", "Qor onboarding page for my team", "what's in my Qor account?", "make a getting started page for our customer".
---

# Qor Getting started

The user is a BD, CI, strategy or investment professional, not a developer. Speak plainly, one step at a time, and never explain how the MCP works unless asked.

The deliverable is one Qor-branded page for **one organisation**, published as an artifact that **refreshes itself from the Qor MCP every time it is opened**, plus a short reply in chat.

Nothing about Qor's briefing types is written into this skill. The page works out everything from what the Qor MCP returns: which briefing types exist and what they need (`list_briefing_templates`), what the organisation has (`list_briefings`), each briefing's inputs (`get_briefing`) and what its newest briefing of each type contains (`describe_section`). From that it generates the tiles, the "What you'll learn" line, the example prompts, the create prompts and the filters. Your job is to gather the raw answers, run the script and publish. Do not hand-write or restyle the page, and never write your own descriptions or prompts into it.

How the live refresh works: the answers you gather are embedded as a snapshot, so the page renders instantly and still works for viewers without the connector. When the page is opened in claude.ai, `page.js` makes the same calls through the viewer's own Qor MCP connector (signed in as the viewer, so each viewer sees only what they can access) and rebuilds the page with the same rules. Briefings whose version hasn't changed since the snapshot are not read again. The header then shows "Live from Qor · refreshed HH:MM". If the viewer has no connector, needs to reconnect, or hasn't allowed it for the page, the header says so and the snapshot stays visible.

## Rules for every answer you give from Qor

- Answer from Qor. If Qor has no briefing for an asset or indication, say so and offer to create one. Never fill the gap from general knowledge or web search.
- Reading is always fine. Creating a briefing is the only write: before creating one, say it uses one briefing from the organisation's allowance and takes up to 2 hours, and wait for the person to approve. Use Qor's own flow: `list_briefing_templates`, `prepare_briefing`, `review_briefing` (show the outcome, issues and corrections), then `create_briefing` only after they confirm.
- End each answer with one suggested next question and a link to the briefing or section in Qor, when you have its address.

## Steps

Every call takes an `intent`. Copy each answer into its file as returned: never summarise, reword or invent fields. Previews in `describe_section` answers can be left out (the script drops them anyway). Work in a folder outside this skill: the files hold the organisation's data.

0. **Permissions first.** claude.ai asks the user to allow each Qor tool the first time it is called, and asks again for every call already in flight, so a batch of new calls means a prompt per call. Before any call, open with a short introduction along these lines, in your own words: "I'll put together a Getting started page for your organisation. To do that I'll read your briefings in Qor with six read-only tools: find_organisations, list_briefing_templates, list_briefings, get_briefing, describe_section and list_briefing_versions. If Claude asks for permission to use one, choose **Always allow** so I can build the page in one go." Keep it friendly and brief, and don't suggest the user has to do anything if they've already allowed the tools. Then make the **first call of each tool on its own** and wait for its answer before calling that tool again or calling anything in parallel. Steps 1-3 already make single calls. After step 3, before any batch, make one `get_briefing`, then one `describe_section`, then one `list_briefing_versions` on the newest completed briefing, one after the other, and keep those answers for steps 4-6 rather than calling them again. If there are no completed briefings, skip this. Only then run the batches in steps 4-6.

1. **Organisation.** Call `find_organisations`. The page is for one organisation. If there is more than one, ask which, unless the user already said. Keep its `id` and `name`.

2. **Briefing types.** Call `list_briefing_templates` and write the answer to `templates.json`.

3. **Briefings.** Call `list_briefings` with that `organisation_id` and write the answer to `briefings.json`. Keep every item, including failed ones and Qor's sample briefing: the page leaves out failed briefings and samples (a sample has a short word id instead of a long id, e.g. `oncology`) by itself. If there are no briefings, write an empty list and carry on: the page shows the empty state.

4. **Inputs.** Group the completed briefings by `templateName`. For each type, call `get_briefing` on its 5 newest briefings by `currentVersionId` (set `version_id` to `currentVersionId`). Write `details.json` as `{"<briefing id>": <answer>, ...}`.

5. **What each type contains.** For the newest completed briefing of each type, call `describe_section` on every section `get_briefing` listed for it. Write `structures.json` as `{"<briefing id>": {"<section key>": <answer or its structure>, ...}, ...}`. If a section is too large to copy in full, keep the field names, kinds and lengths and drop the previews.

6. **Recent updates.** Call `list_briefing_versions` on the 6 most recently updated briefings (by `currentVersionId`, failed ones left out). Write `versions.json` as `{"<briefing id>": <answer>, ...}`. Large histories: read the saved result with `jq`.

7. **Build.**
   ```bash
   python3 <skill-dir>/scripts/build_dashboard.py --org-id <id> --org-name "<name>" \
     --templates templates.json --briefings briefings.json --details details.json \
     --structures structures.json --versions versions.json \
     --date <today YYYY-MM-DD> --out qor-getting-started.html --server "<connector name>"
   ```
   The script prints what it embedded and warns when a type's newest briefing wasn't read or described. Fix a warning by making the missing call and building again.
   `--server` is **the connector you made the calls in steps 1-6 through**: its name exactly as claude.ai shows it. Always give it. The user may have more than one Qor connector, and the page must refresh from the same one its snapshot came from, or the refresh asks a connector that may not know the organisation. Never guess or fall back to another name.

8. **Publish** with the Artifact tool, icon `compass`, and this capability declaration:
   ```json
   {"mcp": {"servers": [{"server": "<same name as --server>", "tools": ["list_briefing_templates", "list_briefings", "get_briefing", "describe_section", "list_briefing_versions"]}]}}
   ```
   The server name must be the same as `--server`. If publishing is refused because no connector has that name, use the connector's display name as claude.ai shows it, rebuild with that same name in `--server`, and tell the user. Never switch to a different Qor connector to make the publish succeed. Same conversation: republish the same path. Another conversation: give the existing artifact's URL after reading it.
   **If you can't publish an artifact** (this client has no artifacts, or publishing fails), skip the page and reply in chat as in step 9, with 3 prompts rather than 1.

9. **Reply** in chat, short:
   - One line confirming it works: "You're connected. <Organisation> has [N] briefings in Qor across [N] briefing types." Count completed briefings only, without samples.
   - What Qor can see and do, in four short lines: reads your organisation's briefings and their sources; asks first before creating a briefing, which uses your organisation's allowance; never edits or deletes briefings; logs each request and its stated intent.
   - One prompt to try now, on their newest briefing, e.g. "Using Qor, what are the five most important points in my “<briefing title>” briefing?"
   - That the page refreshes from Qor when opened (claude.ai asks the viewer to allow the Qor connector the first time), and that work built in Claude isn't saved back to Qor.
   - If the page will be shared: it embeds a snapshot of the organisation's briefings, which anyone given access can see.

## If something goes wrong

- **Qor's tools aren't available:** Qor isn't connected yet. Tell the user to connect Qor in Settings → Connectors and sign in with their Qor.one account, then ask again in a new chat. If Qor shows as "Not added", their organisation's admin needs to add it first.
- **Qor stops answering or asks to sign in again:** start a new chat; if that doesn't help, reconnect Qor in Settings → Connectors.

The connector is the only way to connect; don't suggest another, and never fill the gap from general knowledge.

## What the page contains, in order

1. Header: Qor logo, "Getting started" and the live status.
2. Intro, then **What Qor can see and do**: reads, asks first, never edits or deletes, logs.
3. **At a glance**: the organisation's name; briefings, use cases (briefing types in use), news-triggered updates, more briefing types they can create, and briefings with a new version in the last 7 days.
4. **Your organisation's briefings**: searchable library, filtered by the briefing types they have, each type in its own colour. Failed briefings and samples are never shown.
5. **Latest updates**: news-triggered updates, three visible and the rest scrolling.
6. **What do you want to work on?**: one tile per briefing type the organisation has, in Qor's order. Under the selected tile, "What you'll learn" and prompts in three steps: Ask first, Check the sources, Turn it into deliverables. Each has a Copy button; the rest sit under "More".
7. **Other things you can do with Qor**: every Qor briefing type they don't have yet, what they provide to create one, how to create one, and a create prompt filled with values from their own briefings.
8. **How it fits together**: four one-line steps.

Empty organisation: sections 3 to 8 are replaced by "You don't have a briefing yet", with a prompt to open Qor's sample briefing (when Qor returns one) and a create card for every briefing type.
