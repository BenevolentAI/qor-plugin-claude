#!/usr/bin/env python3
"""Build the Qor Getting started page from raw Qor MCP answers.

Nothing about Qor's briefing types, their descriptions or the example prompts lives here.
The page (assets/page.js) works all of it out from the data, with the same rules for the
embedded snapshot and for the live refresh it runs when opened in claude.ai.

Inputs (JSON files, each holding a tool's answer as returned; a {"result": ...} wrapper is fine):
  --templates   list_briefing_templates
  --briefings   list_briefings for the organisation (keep every item, failed and sample included)
  --details     {briefing_id: get_briefing answer}  for up to 5 newest completed briefings of each type
  --structures  {briefing_id: {section_key: describe_section "structure"}}  for the newest completed briefing of each type
  --versions    {briefing_id: list_briefing_versions answer}  for the 6 most recently updated briefings
"""

import argparse
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
TEMPLATE = HERE.parent / "assets" / "template.html"
PAGE_JS = HERE.parent / "assets" / "page.js"
UUID = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I
)
EVIDENCE = {"sources", "citations", "references", "evidence", "excerpts", "basis"}


def load(path, default):
    if not path:
        return default
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if isinstance(data, dict) and set(data) == {"result"}:
        data = data["result"]
    return data


def unwrap(v):
    return v["result"] if isinstance(v, dict) and set(v) == {"result"} else v


def prune(node):
    """Keep what the page reads from a describe_section structure: kinds, lengths and field names.
    Previews are dropped and evidence lists (sources, citations...) are kept as a key only."""
    if not isinstance(node, dict):
        return node
    out = {"kind": node.get("kind")}
    if "length" in node:
        out["length"] = node["length"]
    fields = node.get("fields")
    if isinstance(fields, dict):
        out["fields"] = {
            k: (
                {
                    "kind": v.get("kind"),
                    **({"length": v["length"]} if "length" in v else {}),
                }
                if k in EVIDENCE
                else prune(v)
            )
            for k, v in fields.items()
            if isinstance(v, dict)
        }
    elif isinstance(fields, list):
        out["fields"] = fields
    if isinstance(node.get("item"), dict):
        out["item"] = prune(node["item"])
    return out


def slim_version(v):
    u = v.get("updateSummary") or None
    return {
        "versionId": v.get("versionId"),
        "trigger": v.get("trigger") or None,
        "updateSummary": None
        if not u
        else {
            k: u.get(k)
            for k in ("toplineTitle", "overallSummary", "impactLevel", "actionItems")
        },
    }


def main():
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("--org-id", required=True)
    ap.add_argument("--org-name", required=True)
    ap.add_argument("--templates", required=True)
    ap.add_argument("--briefings", required=True)
    ap.add_argument("--details")
    ap.add_argument("--structures")
    ap.add_argument("--versions")
    ap.add_argument("--date", required=True, help="today, YYYY-MM-DD")
    ap.add_argument(
        "--server",
        default="Qor",
        help="the name of the Qor connector the snapshot was read through, as claude.ai shows it",
    )
    ap.add_argument("--out", required=True)
    a = ap.parse_args()

    templates = load(a.templates, [])
    briefings = load(a.briefings, [])
    if isinstance(briefings, dict) and "briefings" in briefings:
        briefings = briefings["briefings"]
    details_raw = load(a.details, {})
    structures_raw = load(a.structures, {})
    versions_raw = load(a.versions, {})

    details = {}
    for bid, d in details_raw.items():
        d = unwrap(d)
        details[bid] = {
            "name": d.get("name"),
            "versionId": d.get("versionId"),
            "inputs": d.get("inputs") or {},
            "sections": [
                {"key": s.get("key"), "label": s.get("label")}
                for s in d.get("sections") or []
            ],
        }
    structures = {}
    for bid, secs in structures_raw.items():
        structures[bid] = {}
        for key, st in unwrap(secs).items():
            st = unwrap(st)
            if isinstance(st, dict) and "structure" in st:
                st = st["structure"]
            structures[bid][key] = prune(st)
    versions = {
        bid: [slim_version(v) for v in (unwrap(vs) or [])]
        for bid, vs in versions_raw.items()
    }

    # Checks, so a thin snapshot doesn't go unnoticed (the live refresh fills gaps either way).
    labels = {t.get("label") for t in templates}
    live = [
        b
        for b in briefings
        if UUID.match(str(b.get("id", ""))) and b.get("status") != "failed"
    ]
    warnings = []
    if not templates:
        warnings.append("no briefing types: the page needs list_briefing_templates")
    for t in templates:
        mine = sorted(
            [
                b
                for b in live
                if b.get("templateName") == t.get("label")
                and b.get("status") == "completed"
            ],
            key=lambda b: str(b.get("currentVersionId")),
            reverse=True,
        )
        if not mine:
            continue
        newest = mine[0]["id"]
        if newest not in details:
            warnings.append(
                f"{t['label']}: no get_briefing for its newest briefing ({mine[0]['name']})"
            )
        elif not structures.get(newest):
            warnings.append(
                f"{t['label']}: no describe_section for its newest briefing ({mine[0]['name']})"
            )
    other = sorted(
        {
            str(b.get("templateName"))
            for b in live
            if b.get("templateName") not in labels
        }
    )

    snap = {
        "captured_at": a.date,
        "server": a.server,
        "organisation": {"id": a.org_id, "name": a.org_name},
        "templates": templates,
        "briefings": briefings,
        "details": details,
        "structures": structures,
        "versions": versions,
    }
    data = json.dumps(snap, ensure_ascii=False, separators=(",", ":")).replace(
        "</", "<\\/"
    )
    html = TEMPLATE.read_text(encoding="utf-8").replace(
        "/*__PAGE_JS__*/", PAGE_JS.read_text(encoding="utf-8")
    )
    html = html.replace("/*__QOR_DATA__*/null", data, 1)
    Path(a.out).write_text(html, encoding="utf-8")

    used = sorted(
        {b.get("templateName") for b in live if b.get("templateName") in labels}
    )
    print(
        f"Wrote {a.out}: {len(live)} briefings, {len(used)} of {len(templates)} briefing types in use, "
        f"{len(details)} briefings read, {sum(len(v) for v in structures.values())} sections described, "
        f"{sum(1 for vs in versions.values() for v in vs if v['trigger'])} news updates."
    )
    if other:
        print("Not a current Qor type (shown as 'Earlier format'): " + ", ".join(other))
    for w in warnings:
        print("Warning: " + w, file=sys.stderr)


if __name__ == "__main__":
    main()
