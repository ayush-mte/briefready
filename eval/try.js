// Prints both documents for each message. Uses the real model if ANTHROPIC_API_KEY is set.
//   node eval/try.js            the five sample projects
//   node eval/try.js my.txt     your own message
import { readFile } from 'node:fs/promises';
import { propose } from '../api/analyse.js';
import { acceptAdvice } from '../public/js/advice.js';
import { fromModel, rulesOnly } from '../public/js/pipeline.js';
import { findConflicts, applyConflicts } from '../public/js/conflicts.js';
import { clientDocument, internalDocument } from '../public/js/documents.js';

const file = process.argv[2];
const cases = file ? { [file]: await readFile(file, 'utf8') }
  : JSON.parse(await readFile(new URL('./projects.json', import.meta.url), 'utf8'));
const key = process.env.ANTHROPIC_API_KEY;
for (const [name, original] of Object.entries(cases)) {
  let reply = null;
  try { if (key) reply = await propose(original, key); } catch (error) { console.log(`Model failed: ${error.message}`); }
  const conflicts = findConflicts(original);
  const items = applyConflicts(reply ? fromModel(original, reply.items) : rulesOnly(original), conflicts);
  const extras = { original, advice: reply && acceptAdvice(original, reply), rulesOnly: !reply };
  console.log(`\n===== ${name} (${reply ? reply.model : 'rules only'})\n${clientDocument(items, conflicts, extras)}\n\n${internalDocument(items, conflicts, extras)}`);
}
