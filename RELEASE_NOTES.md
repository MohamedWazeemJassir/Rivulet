## Rivulet v1.1.0

Read-aloud now speaks articles in their own language, notifications can arrive one per article, and Rivulet tells you when a new release is out.

### What's new
- **Read aloud in any language.** Rivulet detects each article's language and picks a matching voice instead of always using the phone's default. Works with whatever your phone's speech engine offers, including third-party engines such as SherpaTTS (Piper voices).
- **Pause and resume at the word.** Pausing read-aloud now remembers where the voice was inside the paragraph and continues from that word, instead of starting the paragraph again. (Android doesn't report exact word positions, so the spot is estimated and can be off by a word or so.)
- **New "Voices and languages" screen** (Settings → Reading): choose Automatic or a fixed language, pick a preferred voice per language with a sample, and jump to your speech engine's settings to add or remove voices. If an article's language has no voice, the player says so and takes you there.
- **One notification per new article.** New setting under Notifications: **Separate** (default) or **Combined**. Separate shows each article on its own, with a summary after 8 so a big first sync doesn't flood you.
- **Update check.** Once a day Rivulet looks for a newer release on GitHub and offers the download (a dialog in the app, and a notification if alerts are on). You can skip a version or turn the check off in Settings.
- **Export saved articles to a folder.** Settings → Export saved articles now lets you save the JSON straight into a folder on your phone (Downloads, for example) as well as share it.
- **More reliable "Load older articles".** Rivulet now tries both common paging styles (WordPress and Ghost/GitHub-style) and remembers which one a blog uses. A dropped connection or busy server no longer marks a blog as having no more articles: you get a message and can try again.
- **Full article loads on more sites.** Pages are now requested like a normal phone browser (and retried once as Rivulet), which fixes many sites that refused the app. When a page still can't be read, the message says why (blocked, human check, needs scripts, PDF, gone) and has an "Open in browser" button.
- **Cleaner article toolbar:** the pill-shaped bar at the bottom of an article no longer has a background.

### Good to know
- Voices live in your phone's speech engine, not in Rivulet, so they take no space in the app. Android only lets the engine install or delete them, so the buttons open the engine's own screens.
- Language detection is automatic and can misjudge very short or mixed-language articles. Set the language manually if that happens.
- The update check makes one public request to the GitHub API per day and sends nothing about you.

### Update
Download `rivulet-1.1.0.apk` below and install it over your existing Rivulet. Your feeds, folders and saved articles are kept. Requires a 64-bit ARM Android device.

Verify (optional): compare `sha256sum rivulet-1.1.0.apk` with `rivulet-1.1.0.apk.sha256`.
