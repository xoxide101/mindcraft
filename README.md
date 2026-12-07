# MindCraft

A Craft-style "third brain": notes, ideas, projects and documents as items, joined by manual links and automatic `[[Title]]` mention links, shown as a live map.

## v1 (this scaffold)
- Static page, data in browser localStorage, JSON export/import.
- Manual typed links (related / part of / blocks); `[[Title]]` mentions become dashed automatic links.
- Search and a force-directed map.

## Planned
1. Server storage behind the craft-api gateway (shared, web-accessible, token auth).
2. Craft apps push documents in (keeping paragraph model and security stamp).
3. AI suggestions from self-hosted llama.cpp/Ollama via the gateway: pending links you accept or reject.

Open `index.html` in a browser to run. Not yet tested in a browser.
