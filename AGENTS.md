# digitz-book-express

The API behind Rusul. It serves the Quran text from `storage/`.

## RED LINE: the Quran text is never changed

This is the one rule with no exception. It binds every person and every agent.

- Never edit, correct, normalise, reformat, translate, shorten or "clean" the
  Quran text: not in the data files, not in a database, not in a migration, not
  in code that writes it back.
- Everything we build goes **around** the text: colour, margins, panels, search,
  notes, translations of the interface.
- Code may make a temporary copy to search or count (for example without
  vowels). That copy is never saved as the text and never shown as the text.
- Show the text right to left and in full, also when the interface is in English.
- The text files are fingerprinted in `../digitz-book/quran-text.lock.json`.
  `npm run check:quran` (run in `../digitz-book`) fails if any of them changes. Never update the lock to
  make a failing check pass: stop and tell the user.


## Accounts

Reading is open. `POST /api/assistant` needs a login; there is no sign-up.

- `npm run user -- add <email>` makes an account or sets a new password (asked
  for, never shown). `remove <email>` and `list` do what they say.
- Accounts are in `users.json`, git-ignored, with hashed passwords. A new
  password ends the old logins. Tests: `npm test`.
- On the server, set `USERS_FILE` in `.env` to a path outside this folder.
  `deploy.sh` packs the whole folder, so a local `users.json` or `.env` would
  overwrite the server's.

## Roots

`storage/deliverables/roots.json` says which root each word of the Quran has. It
is an index of words, not the text. `services/roots.js` reads it; the app gets it
from `GET /api/roots`.

- `words`: spellings without vowels, each under one root only. `forms`: vowelled
  words that belong to another root than their spelling. `kind`: `particle`,
  `name` or `letters` for what is not a root.
- After a change run `npm run check:roots` (also part of `npm test`). Every word of
  both text files must have one entry.
- Corrected in December 2026 against published counts for 1,651 roots: 1,602 are
  equal. The others are choices of ours: الناس under نوس, الملائكة under ألك, السنة
  under سنه as in Ibn Faris, names apart from roots (عاد, مدين).
- Seven words need their context and stay with the likelier root: أسرى (17:1),
  أهلك (20:132), عاد (2:173, 6:145, 16:115), ابن (40:36, 66:11).
