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
