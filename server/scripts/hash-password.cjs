#!/usr/bin/env node
// Usage: npm run hash-password            (prompts, input hidden)
//        printf '%s' "$PW" | npm run hash-password --silent
// Prints a bcrypt hash (cost 12) for ADMIN_PASSWORD_HASH. The password is never echoed or stored.
const bcrypt = require('bcryptjs');
const readline = require('node:readline');

const COST = 12;
const MIN_LENGTH = 12;

function readHidden(prompt) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stderr, terminal: true });
    process.stderr.write(prompt);
    rl._writeToOutput = () => {}; // mute echo
    rl.question('', (answer) => {
      rl.close();
      process.stderr.write('\n');
      resolve(answer);
    });
  });
}

async function readPiped() {
  let data = '';
  for await (const chunk of process.stdin) data += chunk;
  return data.replace(/\r?\n$/, '');
}

(async () => {
  const password = process.stdin.isTTY ? await readHidden('Admin password: ') : await readPiped();
  if (password.length < MIN_LENGTH) {
    process.stderr.write(`Password must be at least ${MIN_LENGTH} characters.\n`);
    process.exit(1);
  }
  if (Buffer.byteLength(password) > 72) {
    // bcrypt ignores everything past 72 bytes; refuse rather than silently weaken it
    process.stderr.write('Password must be at most 72 bytes.\n');
    process.exit(1);
  }
  process.stdout.write(`${await bcrypt.hash(password, COST)}\n`);
})();
