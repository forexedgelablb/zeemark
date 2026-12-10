# ZEEMARK Video Engine — Agnes adapter

## Decision

Agnes Video Generator is adopted as an optional video-rendering engine behind ZEEMARK's existing Video Producer and Creative Lab. It does not replace the ZEEMARK UI, campaign database, product catalogue, agent roles, approval workflow or asset records.

Upstream source: https://github.com/lcy362/agnes-video-generator  
Upstream revision reviewed: `043b6d1e54085fd610ec5a946ee879d2e6028470`  
Upstream release identified in its README: `8.2.1`  
License: MIT. Preserve the upstream copyright and license notice if source files are copied or redistributed.

## What is reused

- Text-to-video and image-to-video generation pipeline.
- Asynchronous task creation and status polling.
- MP4 output retrieval.
- 10-second generation and 720p portrait/landscape dimensions supported by the documented simple-video API.

ZEEMARK owns the campaign brief, brand kit, approved product facts, prompt composition, job-to-campaign mapping, asset metadata, review state and human approval. Agnes owns rendering only.

## Integration boundary

The adapter lives in `@zeemarkt/media-integrations` and calls the Agnes REST service from a trusted server-side runtime. It maps:

| ZEEMARK field | Agnes API field |
|---|---|
| Prompt | `prompt` |
| Duration | `duration` |
| Portrait 9:16 | `video_width=720`, `video_height=1280` |
| Landscape 16:9 | `video_width=1280`, `video_height=720` |
| Rendering mode | `mode=t2v` |
| Resolution | `video_size=720P` |

The adapter supports upstream durations 4, 5, 6, 8, 10 and 12 seconds. ZEEMARK's first creative test uses 10 seconds.

## Security — required before deployment

The upstream Agnes server exposes configuration, task and file-management routes and its documented API does not define an application-user authentication layer. **Never expose the Agnes service directly to the public internet.**

- Run it as a private/internal service reachable only by the ZEEMARK media runtime.
- Configure its Agnes API credential as a server-side secret (`AGNES_API_KEY`); never use `NEXT_PUBLIC_*`, browser storage, client-side fetches or logs for credentials.
- Keep the internal service URL and any gateway token server-side.
- Do not pass customer data, payment data, passwords or unrelated personal data to the renderer.
- Restrict network ingress to the ZEEMARK runtime. If a public ingress is unavoidable, put an authenticated gateway in front of it and disable direct access to the upstream service.
- Keep generated files in private, country-scoped storage. Do not expose the upstream task URL as a public asset URL.
- Use bounded request timeouts and polling. Never automatically retry a task-creation POST after an ambiguous timeout, because the upstream may already have accepted the job.

The current ZEEMARK storefront uses static export. This package is server-only and is not to be imported into client components. A private server-side runtime and authenticated staff-facing proxy are still required before the UI can submit real generation jobs.

## Brand and quality preset

The initial ZEEMARK preset is Modern White Luxury:
- ivory white and pearl dominate;
- champagne, warm beige and restrained soft-gold accents;
- bright diffused studio lighting, clean shadows and premium materials;
- no dominant black backgrounds, neon palettes or generated typography;
- separate 9:16 and 16:9 compositions, not a crop of one master render;
- first experiment: 10 seconds, no voice-over, dialogue, captions or finalized soundtrack.

## Operational limits

- The upstream README describes the hosted Agnes model as free to use with an Agnes API key, but availability, queue capacity, terms and commercial-use rights must be rechecked before production use.
- “Free” does not mean guaranteed capacity, SLA or unrestricted commercial rights.
- Generation is not considered complete until the task reports completion and ZEEMARK has safely stored and verified the resulting MP4.
- Every generated asset remains unapproved until the ZEEMARK Brand Guardian checks it and an authorized human approves the exact asset version.
- No autonomous publishing, ad spend, supplier purchase, payment or refund is enabled by this integration.
