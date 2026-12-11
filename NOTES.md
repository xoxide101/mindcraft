# MindCraft notes

MindCraft is a notes app in the Craft family: a forest of trees and bushes (Trilium-compatible notes, tags and relations), shown as Page, Cards, Sort, Folders, Tree, Forest, Graph, 3D and Library.

## Where it stands (2026-12-07)

- **Status bar** at the bottom: where you are, the zoom of the view, the view buttons. Legends fold away on the right.
- **Library:** bookcase › binder › section › page, with zoom to a document or a line.
- **Site map:** a website or folder mapped as it really is (folders = sections, files = pages), with a ❓ Questions holder for what does not add up. `site-tree.php` lists a site's files read-only.
- **Job Branch** (`js/mc-job.js`), the first *specialty branch*:
  - 📜 Job History · 🌱 Opportunities · 🎯 Pursuing prospects · ⛔ Passed · 💸 Gigs and hustles · 🗂 Cards.
  - Where a job sits is its state; jobs file as part › job board › company, and the folders follow a job when it moves.
  - Pasting a posting keeps a dated copy and makes the cards it names (company, location, person, job site).
  - Contact sheets for people, companies, locations and sources use the ContactsCraft (vCard) fields and save as .vcf.
  - Gigs keep a log of days with live totals.

## Next

- Job History timeline (lanes for jobs that overlap) and the job-detail card.
- Weekly work-search log; frozen résumé versions.
- A "branch kit": new specialty branches from a description instead of new code.
- **Thought flow** ([THOUGHT-FLOW.md](THOUGHT-FLOW.md)): how an idea grows into a product, in three tracks (container, thought, breath), with Rest as a state any work can be in and Listen looping back to new ideas. Design only, not built.
