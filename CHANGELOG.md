# Changelog

## Rivulet v1.1.0

Read-aloud now speaks articles in their own language, notifications can arrive one per article, and Rivulet tells you when a new release is out.

### What's new
- **Read aloud in any language.** Rivulet detects each article's language and picks a matching voice instead of always using the phone's default. Works with whatever your phone's speech engine offers, including third-party engines such as SherpaTTS (Piper voices).
- **Pause and resume at the word.** Pausing read-aloud now continues from the word where it stopped, not the start of the paragraph (estimated, so it can be off by a word or so).
- **New "Voices and languages" screen** (Settings → Reading): choose Automatic or a fixed language, pick a preferred voice per language with a sample, and jump to your speech engine's settings to add or remove voices. If an article's language has no voice, the player says so and takes you there.
- **One notification per new article.** New setting under Notifications: **Separate** (default) or **Combined**. Separate shows each article on its own, with a summary after 8 so a big first sync doesn't flood you.
- **Update check.** Once a day Rivulet looks for a newer release on GitHub and offers the download (a dialog in the app, and a notification if alerts are on). You can skip a version or turn the check off in Settings.
- **Cleaner article toolbar:** the pill-shaped bar at the bottom of an article no longer has a background.

### Good to know
- Voices live in your phone's speech engine, not in Rivulet, so they take no space in the app. Android only lets the engine install or delete them, so the buttons open the engine's own screens.
- Language detection is automatic and can misjudge very short or mixed-language articles. Set the language manually if that happens.
- The update check makes one public request to the GitHub API per day and sends nothing about you.


## Rivulet v1.0.0

The first stable release of Rivulet: a free, open-source RSS reader with no account, no ads and no server. Everything stays on your device.

### Highlights
- **Reads everything:** RSS 2.0, RSS 1.0 (RDF) and Atom feeds, with thumbnails.
- **Easy to follow:** add a feed by website, feed URL or YouTube channel URL. Feeds are auto-discovered.
- **In-app reader:** light and dark themes, adjustable text size, and a **Full article** mode for feeds that only send a teaser.
- **Listen:** text-to-speech with pause, previous/next paragraph, speed control and paragraph highlighting.
- **Organise:** folders, unread counts, Save for later (readable offline), search, and mark read/unread.
- **Import and export:** OPML for feeds, JSON for saved articles.
- **New article alerts (optional, off by default):** Android checks your feeds in the background and notifies you of new posts. Mute individual feeds from their long-press menu.
- **Offline-first:** articles are stored on your device.
- **Starter blogs:** a pre-added Engineering Blogs folder to get you going.

### Install
1. Download `rivulet-1.0.0.apk` below.
2. Open it on your phone and allow "Install from unknown sources" if prompted.
3. Open Rivulet and add your first feed.

**Requirements:** an Android device with a 64-bit ARM processor (nearly all phones from the last several years). Older 32-bit devices and x86 emulators are not supported.

### Verify your download (optional)
Compare the SHA-256 checksum of the APK with `rivulet-1.0.0.apk.sha256`:
```bash
sha256sum rivulet-1.0.0.apk
```

### Known limitations
- No cross-device sync and no instant push notifications (both would need a server). Optional alerts on Android are checked in the background every 30 minutes or so, and Android may delay them.
- Reddit ended RSS support, so subreddits cannot be followed.
- Some sites block non-browser clients, so their feeds may fail to load.
- The "Full article" extractor is a lightweight heuristic and may not work on paywalled or script-heavy pages.

### Feedback
Found a bug or have an idea? [Open an issue](https://github.com/MohamedWazeemJassir/Rivulet/issues/new/choose).

Licensed under the [MIT License](https://github.com/MohamedWazeemJassir/Rivulet/blob/main/LICENSE).
