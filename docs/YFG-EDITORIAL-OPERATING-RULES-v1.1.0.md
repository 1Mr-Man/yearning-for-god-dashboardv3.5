# Yearning for God editorial operating rules

**Version:** 1.1.0 · **Status:** Proposed human editorial baseline · **Effective:** 2026-12-18 · **Owner:** YFG editorial lead

## Identity and audience

Yearning for God (YFG) is a premium, trustworthy, timeless Christian media brand inspired by Psalm 42:1–2. We help people grow in hunger for God, pursue him, know him through Scripture, love him, and deepen their relationship with him. YFG is a discipleship and Christian media ministry, not a motivational-content channel. Every item should serve spiritual formation and point beyond the brand to God.

Primary audience: global Christians and people seeking God, including non-Christians. Write accessibly across cultures and levels of biblical literacy; explain specialist terms and avoid presenting one denomination's disputed interpretation as universal. Preserve YFG's explicit Christian identity while welcoming sincere questions.

## Pillars

1. **Hunger and intimacy with God:** desire for God, abiding, prayer, spiritual disciplines.
2. **Knowing God through Scripture:** careful biblical teaching, context, theology, biblical literacy.
3. **Prayer and worship:** reverent prayer, worship, lament, thanksgiving, surrender.
4. **Christlike formation:** obedience, character, love, holiness, forgiveness, service.
5. **Hope in suffering:** lament, comfort, endurance, and hope without promising outcomes God has not promised.
6. **Faith in everyday life:** relationships, work, family, vocation, stewardship, and community grounded in Scripture.

Each package names one primary pillar and optionally one secondary pillar. Pillars are editorial lenses, not claims of equal authority.

## Series and formats

Repeatable series, each with an accountable editor and review date: **The Thirsting Heart** (devotion and spiritual practice); **Word in Context** (passage context, meaning, application); **A Prayer for the Way** (Scripture-shaped prayer, including lament and intercession); **Sermon to Life** (one approved sermon insight faithfully applied); **Faithful Witness** (consented testimony with pastoral/safeguarding review); **Quiet Worship** (original or properly licensed music and reflection).

Formats include long-form teaching, sermon, devotional article, short video, audio reflection, prayer, study guide, quote card, newsletter, and platform caption. Choose a format to serve the idea. Video blueprints specify platform, target duration, hook, beats, Scripture/context, visuals/audio, captions, CTA, and rights checklist. Duration is selected for the platform and creative need, never inferred from an unsupported trend.

## Cadence and tone

Plan weekly after capacity review. Initial ceiling: one substantial source message per week, up to two derivatives from that message, and one community/prayer item if capacity allows. These are ceilings, not quotas. Leave room for pastoral response, rest, review, and ministry needs. Never multiply one sermon into dozens of near-duplicate scheduled posts. Calendar entries are visibly briefs until copy is written and reviewed.

Tone: reverent, warm, clear, thoughtful, humble, compassionate, precise, and enduring. Prefer substance over urgency, hype, engagement bait, exaggerated certainty, and manipulative fear. Avoid prosperity guarantees, careless spiritual warfare claims, shaming, partisan framing, and claims that suffering reflects deficient faith. Invitations to respond are optional and sincere; slogans do not replace explanation.

## Source and research standards

Every idea and production package records its primary pillar, series, source type and reference/URL, date accessed or recorded, Scripture reference/translation/passage context, audience need, format and rationale, evidence summary, and uncertainty. Research records author/publisher, publication date, URL, access date, the exact relevant claim, and what it supports; distinguish primary sources, scholarship, reporting, and interpretation. Trends and rankings are hypotheses until backed by dated, attributable sources. Never invent citations, quotations, statistics, testimony details, or performance claims. Unverified assertions remain flagged for research.

## Scripture, rights, and consent

Record Scripture reference, translation/version, exact text when quoted, attribution line, and permission/license. Verify translation-specific use against the publisher's current policy. Track source URLs, exact quote text, author/speaker attribution, permission evidence, testimony consent and scope, and music/visual provenance and license. Label paraphrases; do not put paraphrases in quotation marks. Verify exact quotations against source. Unknown rights status blocks public release. Automated checks never grant permission.

## Human review and AI boundaries

AI may assist research summaries, outlines, first drafts, variations, metadata, captions, transcripts, clip suggestions, asset checklists, and reports. AI is not factual, theological, pastoral, or legal authority. A server-side workflow stores input, source references, output, provider/model, status, timestamps, and retry/idempotency key; provider credentials stay server-side. Outputs preserve references and mark paraphrases versus exact quotes.

Human sign-off is mandatory for biblical interpretation, sensitive stories, testimony consent, exact quotations, final scripts, rights decisions, and final editorial approval. States: `brief` → `draft` → `needs_review` → `approved` → `scheduled` → `published`; failures use `failed` and require review before retry. Saving a brief must never imply finished copy. No score, model, or automated check proves biblical correctness, truth, consent, or permission.

## Publishing, analytics, and success

Default to manual publishing. Automated publishing requires a verified, approved server-side integration with OAuth/secret protection, platform media/metadata validation, rate limits, retries, idempotency/duplicate prevention, audit logs, pause switch, and reconciliation against platform post IDs/URLs. Publish only explicitly approved and scheduled work. A scheduler run is not evidence of publication; `published` requires a confirmed platform response or human-verified public URL.

Link dated metrics to source message, series, format, and creative version. Report reach, watch time, retention, saves, shares, comments, subscriptions, and revenue as distinct growth/business measures. Report voluntary reflection/prayer participation separately, with privacy and consent; it is not a proxy for spiritual maturity. Recommendations cite observations and uncertainty; correlation is not causation.

Quality measures: contextual Scripture use, source traceability, rights completeness, review completion, corrections, audience usefulness. Ministry measures: voluntary reflection, prayer, Scripture engagement, community participation. Audience measures: qualified watch time, returning viewers, saves, thoughtful comments, subscriptions. Operations: sustainable workload, approved releases, rework, failures, duplicates, review turnaround. Revenue remains separate. Set numerical targets only after a dated baseline.

## Required package schema

```yaml
editorial_rules_version: 1.1.0
title: ""
pillar: ""
series: ""
source_message_id: ""
sources: [] # title, author/publisher, URL, published_at, accessed_at, claim_supported
scripture: [] # reference, translation, exact_text_or_paraphrase, context_notes, reviewer
audience_need: ""
format: ""
format_rationale: ""
evidence_summary: ""
trend_hypothesis: null # hypothesis, dated_source, observed_at, caveat
rights: [] # quote/asset, attribution, permission_or_license, evidence_url, status
testimony_consent: null # scope, evidence reference, reviewer
creative_version: ""
workflow_status: brief
ai_assistance: [] # task, provider, model, input_ref, output_ref, status, idempotency_key
review: # human attestations and timestamps
  interpretation: null
  exact_quotes: null
  sensitive_content_and_consent: null
  rights: null
  final_script: null
  editorial_approval: null
```

Approval checklist: audience need; pillar/series fit; dated evidence; Scripture context/translation; quote/paraphrase labels; rights/consent; format and accessibility; named human reviews. Missing evidence remains visibly incomplete and blocks approval/scheduling.

## Six executable workflow templates

Each accepts a validated package and returns structured JSON with `source_refs`, `uncertainties`, `human_review_required`, `paraphrase_or_quote_labels`, and `completeness`. Server validates required fields. None may approve content.

1. **Research brief.** Input: question, audience need, pillar, Scripture scope, source allowlist. Output: dated evidence, claim/source mapping, counterevidence, uncertainty, context, gaps. Checklist: every claim has a dated source; evidence/inference distinguished; trends are not authority.
2. **Series evaluation.** Input: series charter, dated episodes, linked metrics, ministry feedback. Output: promise/fit, quality/workload patterns, audience evidence, ministry signals, risks, continue/revise/pause recommendation. Checklist: growth and ministry separate; dates, denominators, limitations included.
3. **Video blueprint.** Input: approved source message, pillar, platform, target duration, audience need. Output: timed beats, hook, outline, on-screen text, visual/audio plan, CTA, captions/accessibility, rights checklist. Checklist: timing adds up; context retained; claims supported; unresolved rights block production.
4. **First script draft.** Input: approved research/source, Scripture/context, audience, format. Output: labeled draft, source markers, quote/paraphrase labels, questions, review checklist. Checklist: traceable sources, context intact, no fabricated quotes, interpretation flagged.
5. **Repurposing package.** Input: one approved source message ID and approved script, target formats/platforms. Output: linked derivative briefs/drafts, citations, contextual differences, metadata, captions/transcript/clip suggestions, asset checklist. Checklist: all derivatives link to source; new claims need evidence; derivatives remain drafts.
6. **Performance report.** Input: dated metrics joined to source/series/format/version and ministry feedback. Output: observations, comparisons, caveats, recommendations, next measurement. Checklist: provenance/missing data shown; no causal claim from correlation; ministry, growth, revenue separate.

## Rollout and versioning

Roll out in order: research → approved script → human publishing; metadata/repurposing; asset generation/transcoding; one-channel-at-a-time publishing; scheduled analytics/recommendations. At every stage test transitions, permissions, duplicate/retry behavior, and provider failures. Editorial lead records each rules change with date, reason, and affected packages. Packages retain their original version and are re-reviewed after material changes.

## Storytelling and digital host (v1.1 additions)

YFG combines four delivery modes: intellectually curious and calm; energetic and persuasive when the subject warrants it; warm and conversational; and scholarly, articulate, and appropriately authoritative. The mix serves clarity and care, never performance for its own sake. Use an original YFG voice and structure. Learn general craft principles such as clear hooks, relatable illustrations, narrative, and memorable frameworks; do not imitate another creator's signature phrasing, persona, scripts, or visual identity.

Expanded editorial lanes: Bible explained; understanding life through Scripture; lessons from biblical characters; Kingdom principles; spiritual growth; biblical history and context; attributed Christian books and teachers; and faith in modern society. These lanes map to the six existing pillars and do not replace source, Scripture, rights, or pastoral review requirements.

For long-form video, a flexible 12–20 minute blueprint may allocate time to hook, human story or illustration, biblical revelation, contextual deep dive, practical framework, reflection, and closing. Set target duration per idea; timestamps are a planning aid, not a quota. Each blueprint specifies timed beats, source message, Scripture context, visual/audio plan, accessibility, CTA, and rights checklist. Use cinematic imagery, diagrams, maps, captions, and sound only when they clarify the message and have documented rights. Do not promise a fixed number of derivative assets; every repurposed item must link to one approved source message and receive its own review.

The recurring presenter is an original fictional Chinese male synthetic host, not a real person or an authority with lived testimony. Maintain consistent appearance, wardrobe, voice, and delivery; avoid caricature, cultural shorthand, or implying ethnicity confers theological authority. Disclose clearly in the channel/about information and when reasonably needed in the video or metadata that the presenter is AI-generated and fictional. Never invent biography, personal conversion, pastoral credentials, church membership, or first-person testimony for the character. Human editors and qualified reviewers remain accountable for teaching and interpretation.
