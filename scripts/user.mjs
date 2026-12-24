// Accounts for the assistant and for saving. Run on the server:
//   npm run user -- add name@example.org      (asks for the password; also changes it)
//   npm run user -- remove name@example.org
//   npm run user -- list
import { createInterface } from "node:readline";
import { createRequire } from "node:module";
import { Writable } from "node:stream";

const { setUser, removeUser, listUsers, MIN_PASSWORD } = createRequire(import.meta.url)("../services/auth.js");
const [action, email] = process.argv.slice(2);

// Typed without showing it. The reader draws into nothing: on the screen it would
// wipe the question whenever the window changes size or a letter is deleted.
const readPassword = async () => {
  const nowhere = new Writable({ write: (_text, _encoding, done) => done() });
  const lines = createInterface({ input: process.stdin, output: nowhere, terminal: process.stdin.isTTY });
  const answers = lines[Symbol.asyncIterator]();
  const ask = async (label) => {
    process.stdout.write(label);
    const { value, done } = await answers.next();
    process.stdout.write("\n");
    if (done) throw new Error("Stopped. Nothing was saved.");
    return value;
  };
  let password;
  while (!password) {
    const typed = await ask(`Password (at least ${MIN_PASSWORD} characters, not shown): `);
    if (typed.length < MIN_PASSWORD) console.log("Too short. Try again.");
    else if ((await ask("Same password again: ")) !== typed) console.log("The two passwords differ. Try again.");
    else password = typed;
  }
  lines.close();
  return password;
};

try {
  if (action === "add" && email) {
    const password = await readPassword();
    console.log(`Saved: ${await setUser(email, password)}`);
    console.log("Now log in on the app's login page, in the browser.");
  } else if (action === "remove" && email) {
    console.log(removeUser(email) ? `Removed: ${email}` : `No account: ${email}`);
  } else if (action === "list") {
    console.log(listUsers().join("\n") || "No accounts yet.");
  } else {
    console.log("Use: npm run user -- add|remove <email>, or: npm run user -- list");
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
