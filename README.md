# Four Together — Connect Four

A static website with same-screen Connect Four and optional online two-player rooms.

## 1. Publish on GitHub Pages

1. Sign in to https://github.com and create a new **public** repository, e.g. `four-together`.
2. Choose **Add file → Upload files** and upload `index.html`, `style.css`, `app.js`, `firebase-config.js` (and optionally `README.md`). Keep them in the repository root.
3. Open **Settings → Pages**. Under **Build and deployment**, select **Deploy from a branch**, branch **main**, folder **/(root)**, then **Save**.
4. After GitHub publishes, your site should be at `https://YOUR-USERNAME.github.io/four-together/` (substitute your username and repository name).
5. **Same-screen mode works right away.**

Note: opening `index.html` directly as a `file://` URL may block JavaScript modules. Use the GitHub Pages URL, or a local web server such as `python3 -m http.server 8000`.

## 2. Enable online multiplayer (one-time Firebase setup)

1. Visit https://console.firebase.google.com/ and **Add project**. Google Analytics is optional.
2. In **Build → Authentication → Sign-in method**, enable **Anonymous** sign-in.
3. In **Build → Realtime Database**, create a database. Select a nearby region and start in **locked mode**.
4. In **Realtime Database → Rules**, paste the contents of `database.rules.json`, then **Publish**. These are example rules for a casual private game, not hardened anti-cheat rules.
5. In **Project settings → General → Your apps**, register a **Web app** (the `</>` icon). Copy its `firebaseConfig` fields into `firebase-config.js`. **Important:** include `databaseURL`, which you can find at the top of the Realtime Database **Data** tab if the snippet omits it.
6. Commit the updated `firebase-config.js` to your GitHub repository. Reload your published website.
7. One player selects **Play online → Create room**, then **Copy invite**. The other opens the same website, selects **Play online**, enters the room code, and clicks **Join**.

Firebase's public web config is intended to be included in browser applications. Your actual access controls are the database rules and Firebase Authentication. Never put service-account private keys in this website.

## Notes

- Online rooms are designed for **two players**, with a short invite code. Room data is readable by other authenticated visitors who know or guess a code; do not use real secrets or sensitive personal data as player names.
- Both room players can start new rounds and reset scores. The rules are suitable for friendly games, not secure ranked or competitive play. They do not independently validate each move or prevent deliberate tampering by a technical participant.
- Rooms remain in Firebase until manually removed. For casual use this is fine; periodically delete old rooms in Realtime Database → Data, or configure a cleanup process.
- If you see `auth/unauthorized-domain`, add your GitHub Pages domain to Firebase Authentication → Settings → Authorized domains.
- If online mode reports `PERMISSION_DENIED`, verify that you published rules to **Realtime Database**, not Firestore, and that `databaseURL` points to the correct database.
- You can customize the title, player defaults, colors, and typography in `index.html` and `style.css`.
