# Privacy

How Reading Works is made for young children (pre-K to grade 3), so it collects nothing.

- No accounts, no names, no sign-in.
- No microphone, camera or location. The server also tells the browser to refuse them (`Permissions-Policy`).
- No cookies, local storage, session storage or IndexedDB.
- No analytics, beacons, ads, fonts or scripts from other sites. A strict Content Security Policy allows only this site's own files.
- No access logs on the server.
- Settings such as calm motion live only in the page address (`?motion=reduce`) and are not stored.

`npm run check` enforces these rules on every build, and the build stops if any of them break.
