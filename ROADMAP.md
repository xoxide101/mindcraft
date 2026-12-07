# MindCraft roadmap

Goal: everything Trilium Notes and QNAP Notes Station do, plus map, Craft-app ingest and AI-assisted links.
No server addresses or credentials belong in this repo; they live in a git-ignored `server/config.local.php`.

## Parity checklist
Trilium-like:
- [ ] Note tree with clones (one note in many places)
- [ ] Note types: text/rich, markdown, code, mermaid, canvas, book, web view, saved search
- [ ] Attributes (labels/relations), templates, promoted attributes
- [ ] Revisions / history, trash, protected (encrypted) notes
- [ ] Attachments and images, internal `[[links]]`, backlinks, link map
- [ ] Full-text search, saved searches, day/journal notes
- [ ] Scripting hooks, import/export (HTML, Markdown, ZIP, OPML), sync between instances
Notes Station-like:
- [ ] Notebooks and shelves, tags, color labels
- [ ] To-do/checklists and reminders, note locking
- [ ] Share links (read-only / expiring), multi-user permissions
- [ ] Web clipper, attachments, mobile-friendly UI, export to PDF/HTML
MindCraft additions:
- [x] Manual typed links and automatic `[[mention]]` links, map view
- [ ] Craft-app ingest through the gateway (paragraph model and security stamp)
- [ ] AI suggestions (llama.cpp/Ollama via gateway), pending until accepted
- [ ] Auto-linking by shared people, dates, tags, embeddings

## Storage
- MySQL: system of record (notes, tree, links, attributes, revisions, FTS).
- MongoDB: optional, for raw ingested Craft documents and embeddings/suggestions.
- Server layer: small PHP API under `server/` using PDO, behind craft-api gateway auth.
- Browser localStorage stays as an offline cache/fallback.
