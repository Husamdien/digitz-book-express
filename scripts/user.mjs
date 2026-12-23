// Accounts for the assistant and for saving. Run on the server:
//   npm run user -- add name@example.org      (asks for the password; also changes it)
//   npm run user -- remove name@example.org
//   npm run user -- list
import { createInterface } from "node:readline";
import { createRequire } from "node:module";

const { setUser, removeUser, listUsers } = createRequire(import.meta.url)("../services/auth.js");
const [action, email] = process.argv.slice(2);

// Typed without showing it.
const readPasswords = async () => {
  const lines = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
  lines._writeToOutput = () => {};
  const answers = lines[Symbol.asyncIterator]();
  const ask = async (label) => {
    process.stdout.write(label);
    const { value = "" } = await answers.next();
    process.stdout.write("\n");
    return value;
  };
  const password = await ask("Password (at least 12 characters, not shown): ");
  const again = await ask("Again: ");
  lines.close();
  if (again !== password) throw new Error("The two passwords differ.");
  return password;
};

try {
  if (action === "add" && email) {
    const password = await readPasswords();
    console.log(`Saved: ${await setUser(email, password)}`);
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
