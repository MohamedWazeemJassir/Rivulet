# Rivulet

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

<a href="https://www.producthunt.com/products/rivulet-2?embed=true&utm_source=badge-featured&utm_medium=badge&utm_campaign=badge-rivulet-2" target="_blank" rel="noopener noreferrer">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1330201&theme=dark&t=1795625440371">
    <img alt="Rivulet - Private, open-source RSS reader for Android | Product Hunt" width="250" height="54" src="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1330201&theme=light&t=1795625366370">
  </picture>
</a>

A free, open-source RSS reader for Android (and iOS) built with **React Native + Expo SDK 57**. It follows the familiar Feedly-style layout — Today feed, folders, Saved, a clean in-app reader — with no account, no ads and no server. Everything lives on your device.

## Install

Download the latest APK from the [Releases page](https://github.com/MohamedWazeemJassir/Rivulet/releases) and sideload it on Android.

## Run it from source

```bash
git clone https://github.com/MohamedWazeemJassir/Rivulet.git
cd Rivulet
npm install
npx expo start
```

Then press `a` for an Android emulator, or scan the QR code with **Expo Go** on your phone.

### Build an installable APK (free)

```bash
npx eas-cli@latest login            # free Expo account
npx eas-cli@latest build -p android --profile preview
```

The `preview` profile in `eas.json` already produces a sideloadable `.apk`. The first build asks you to link the project to your own Expo account.

Or build locally with Android Studio installed: `npx expo run:android`.

## Features

**Reading**
- RSS 2.0, RSS 1.0 (RDF) and Atom feeds, with thumbnails pulled from media tags, enclosures or the first image
- In-app reader with light/dark theming, adjustable text size, sanitised HTML and tappable links
- **Full article** mode (extracts the page text for feeds that only send a teaser; fetched automatically for short teasers)
- **Listen** to any article with text-to-speech: a player whose pause continues from the word where it stopped,  previous/next paragraph and speed (0.75×–2×), the paragraph being read is highlighted, and tapping a word starts reading from there. Read-aloud works in any language your phone has a voice for: it detects each article's language (or you set one) and picks a matching voice. Manage languages and voices under Settings → Voices and languages
- **New article alerts** (optional, off by default): Android checks your feeds in the background about every 30 minutes or less often and shows a notification for new posts (one per article, or a single combined one: your choice); mute individual feeds from their long-press menu. No server or account involved
- **Update check** (on by default, can be turned off): once a day Rivulet asks the public GitHub API for the latest release and offers the download when there is a newer one. It sends nothing about you
- Previous / next article without leaving the reader
- Open in the in-app browser instead of the reader, if you prefer

**Organising**
- Follow by website, feed URL or YouTube channel URL — feeds are auto-discovered (Reddit ended RSS support on Nov 13, 2026, so subreddits can't be followed)
- Folders, rename, move, unfollow, per-feed and per-folder unread counts
- Save for later (kept forever, readable offline)
- Mark read / unread, mark all read, "mark this and above as read"
- Search across titles, summaries and feed names
- OPML import (file or pasted text) and export
- Saved articles export/import as JSON in Feeder's `feeder-saved-articles` format (Rivulet adds the offline article text as an extra field)

**Starter blogs**
- On first launch, a starter **Engineering Blogs** folder is pre-added (Anthropic, Netflix, Uber, Cloudflare, Meta, Stripe). Edit `DEFAULT_FEEDS` in `src/lib/catalog.js` to change it

**Polish**
- Cards / list / titles-only layouts, 5 accent colours, system/light/dark theme
- Pull-to-refresh, refresh on launch and on return after 20+ minutes
- Offline: articles and bodies are stored in SQLite; per-feed retention (30/60/100)
- Launcher icon colour follows your accent colour (Android, optional, in Settings)
- Haptics, long-press quick actions, share, copy link

## Project layout

```
App.js                     navigation, hydration, auto-refresh
src/store.js               zustand store (feeds, folders, articles, settings) persisted to SQLite
src/hooks.js               filtered article lists, unread counts
src/theme.js               light/dark palettes + accent
src/lib/rss.js             fetch, parse (RSS/Atom/RDF), feed discovery
src/lib/opml.js            OPML import/export
src/lib/savedJson.js       Saved-articles JSON export/import (Feeder format)
src/lib/html.js            sanitiser, reader-mode extractor, article page template
src/lib/contentStore.js    article bodies, stored separately for offline reading
src/lib/catalog.js         Starter blogs pre-added on first launch (edit freely)
src/screens/*              Home, Feeds, Saved, Settings, Article, AddFeed, Search, FeedArticles
src/components/*           ArticleCard, ArticleList, shared UI (header, sheets, prompt, chips)
```

## Notes and limits

- **No cross-device sync and no server-sent (push) notifications**, since both need a server. The app does offer optional, Android-only *New article alerts*: it checks your feeds on the device in the background and shows a local notification. Alerts are not instant, and Android may delay them to save battery. Otherwise the app refreshes when you open it.
- Feeds are fetched directly from your phone, so some sites that block non-browser clients may fail; the feed shows the error under *Feeds*.
- Plain-HTTP feeds are allowed on Android via `expo-build-properties` in `app.json`.
- Feed icons are loaded from Google's favicon service (`google.com/s2/favicons`). Swap `faviconFor()` in `src/store.js` if you would rather not call a third party.
- Starter blog URLs are publishers' public feeds; publishers occasionally change them, so edit `src/lib/catalog.js` if one stops working.
- The "Full article" extractor is a lightweight heuristic, not a full Readability implementation. Paywalled and heavily scripted pages may not extract.

## Performance notes

- **Boot:** the store is hydrated synchronously from SQLite, so cached articles render on the first frame (no spinner screen). The launch refresh starts only after the first frame has painted.
- **Persistence:** state writes are coalesced (one write per ~1.5 s, plus a flush when the app goes to the background) instead of re-serialising every article on each tap.
- **Refresh:** feeds are fetched 6 at a time with conditional requests (`ETag` / `Last-Modified`), so unchanged feeds cost one tiny 304 and no parsing. Only the newest `maxPerFeed` items are parsed, and the UI gets a breather between download and parse. A refresh that finds nothing new doesn't re-render the lists.
- **Images:** newest article images are prefetched after a refresh; list images use `resizeMethod="resize"` (decoded at view size) with a short fade.
- **Lists:** cards receive theme colours as props (no per-row store subscriptions) and the FlatList uses clipped subviews + smaller render batches.
- **Reader:** article bodies are read synchronously, so the reader opens without a loading flash. Adding a feed probes candidate feed URLs in parallel.

### More performance tips

- Import icons as `@expo/vector-icons/Ionicons`, never from the package root: the root entry bundles all 19 icon fonts (~4 MB) and their glyph maps.
- List hooks (`src/hooks.js`) key off the few feed fields they read, so a refresh (which rewrites `lastFetched`/`etag` on every feed) does not re-filter and re-sort every article.
- Article bodies live in separate SQLite rows (`src/lib/contentStore.js`); the main state blob is written at most once per 1.5 s.
- Keep `ArticleList` callbacks referentially stable (`open` reads the id list from a ref) so a single changed row re-renders only that row.

## Feedback

Bug reports and feature ideas are welcome via [Issues](https://github.com/MohamedWazeemJassir/Rivulet/issues). Rivulet is maintained by one person and is not accepting pull requests. To report a security problem, see [SECURITY.md](SECURITY.md).

## License

Rivulet is released under the [MIT License](LICENSE). Third-party libraries keep their own licences; the in-app *About* screen lists them.
