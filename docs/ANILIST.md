# AniList sync

BookOrbit can push manga reading progress to AniList. The integration is one-way: BookOrbit sends status, chapter or volume progress, and a score to the linked AniList entry. It does not import AniList history or read dates.

## Setup

1. Create an AniList API client at <https://anilist.co/settings/developer>.
2. Set its redirect URL to `https://anilist.co/api/v2/oauth/pin`.
3. Put the client ID in `ANILIST_CLIENT_ID` and restart the server. Without it, users can still paste a token, but the settings page cannot show the authorization link.
4. Open Settings > Integrations > AniList, follow the authorization link, approve BookOrbit, copy the token AniList shows, and paste it into BookOrbit.
5. Open a book's details and use **Link AniList** to search for its manga entry. Turning on **Link every book in this series** applies the same AniList entry to the other books in that series.

The `anilist_sync` permission gates the integration. Superusers have it implicitly.

## What syncs

- **Status:** unread or want to read becomes Planning, reading becomes Current, on hold becomes Paused, read or skimmed becomes Completed, abandoned becomes Dropped, and rereading becomes Repeating.
- **Progress:** a book with a `chapter` or `issue` series unit updates chapter progress. A book with a `volume` unit updates volume progress. A book without a series position only updates status and score.
- **Score:** the average of the linked books' ratings, converted to the account's AniList score format.
- **Timing:** automatic updates run on status, progress and rating events. The sync options can turn each trigger off. **Sync all** in Settings > Integrations > AniList sends every linked entry immediately.

## Limitations

- Linking is manual. AniList search suggests entries, but the user chooses the match.
- Progress is stored per book. Linking one volume does not automatically link the rest unless **Link every book in this series** is used.
- AniList entries without chapter or volume numbers only receive status and score updates.
- There is no AniList import, no read-date sync, and no two-way conflict resolution.

## Rate limits

AniList allows roughly 90 requests per minute. The server throttles each account to one request every 700 ms and retries HTTP 429 responses twice.
