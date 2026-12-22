# Qor

Sourced, always-current biopharma briefings for BD, competitive intelligence,
strategy and investment teams.

## What Qor is

Qor is a biopharma intelligence platform. It turns a question like "who competes
with our asset?", "which partner should we approach?" or "what is this asset
worth?" into a structured briefing. Each briefing is ranked and scored, and every
finding links back to the public source it came from: company filings, trial
registries, regulators, patent offices and peer-reviewed papers.

Qor offers a growing range of briefing types for BD, competitive intelligence,
strategy and investment questions. The Qor plugin brings these briefings into
Claude. Ask about your organisation's briefings in plain language and get answers
that come from Qor, with the section and version cited. You can drill down to the
source evidence, turn findings into decks, memos and outreach, and start new
briefings without leaving the conversation.

## What you can do through the Qor MCP

- **Find and read briefings:** list every briefing across your organisations,
  open one's table of contents, and pull just the section or field you need.
- **Ask precise questions:** "What are the five most important points in my IgAN
  competitive briefing?" or "Which partners are in tier 1, and why?" Answers keep
  Qor's figures, phases and names exactly as written.
- **Check the evidence:** search the source documents behind a briefing to
  confirm a claim or recover a detail the summary left out.
- **Create new briefings:** choose a briefing type, have Qor review your inputs
  and suggest corrections, then confirm. Claude never starts a briefing without
  your explicit approval.
- **Build deliverables:** turn briefings into slides, memos, investor emails,
  dashboards and comparison tables in Claude.

## Featured skill: Getting started

Start here after installing the Qor plugin. Say "Get me started with Qor" and
Claude checks that the connection works, explains what Qor can see and do, and
builds your organisation's own Getting started page. The page shows your
briefings, the latest updates and ready-to-use prompts written from your own
work, and it refreshes from Qor each time it's opened.

## Security

- **Your access only:** every request runs as the signed-in Qor user,
  so Claude sees only the organisations and briefings that user can see.
- **Read-first:** reading briefings and sources is the default. Creating a
  briefing is the only action that changes anything, and it always needs
  explicit confirmation.
- **No edits or deletions:** briefings are never changed or removed through the
  plugin.

## Connection and data

The plugin connects to the Qor MCP server at `https://mcp.qor.one/mcp`. You sign
in with your Qor account. Your questions and the briefing content Claude reads
go between Claude and mcp.qor.one, and nowhere else. Each tool call, including
the purpose Claude gives for it, is logged by Qor for auditing. The plugin itself
stores nothing.

The Getting started skill includes a small Python script that builds its page
from the Qor answers Claude has already fetched; the script makes no network
calls. When the page is opened in claude.ai, it refreshes its data through the
same Qor connection, and it loads the Roboto fonts from Google Fonts.

Privacy: the Qor Privacy Policy in the [Qor Trust Center](https://trust.qor.one/).

## Help and support

- Setup steps and help: [mcp.qor.one](https://mcp.qor.one/)
- Support: [hello@qor.one](mailto:hello@qor.one)
