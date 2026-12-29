// Scores the food-delivery message. Real model (3 runs) if ANTHROPIC_API_KEY is set, else rules only.
// Phrase matching shows whether a fact was kept, not whether it was understood. Read the output too.
import { readFile } from 'node:fs/promises';
import { propose } from '../api/analyse.js';
import { acceptAdvice } from '../public/js/advice.js';
import { fromModel, rulesOnly } from '../public/js/pipeline.js';
import { questionList } from '../public/js/documents.js';
import { MAX_QUESTIONS } from '../public/js/questions.js';

const read = (name) => readFile(new URL(name, import.meta.url), 'utf8');
const text = await read('./food.txt');
const expected = JSON.parse(await read('./food.expected.json'));
const key = process.env.ANTHROPIC_API_KEY;
for (let run = 1; run <= (key ? 3 : 1); run++) {
  const started = Date.now();
  let reply = null;
  try { if (key) reply = await propose(text, key); } catch (error) { console.log(`Run ${run} FAILED: ${error.message}`); continue; }
  const items = reply ? fromModel(text, reply.items) : rulesOnly(text);
  const quotes = items.filter((i) => i.start >= 0).map((i) => i.quote.toLowerCase());
  const has = (fact, max) => quotes.some((q) => q.length <= max && q.includes(fact.toLowerCase()));
  const missed = expected.facts.filter((f) => !has(f, Infinity));
  const alone = expected.facts.filter((f) => has(f, 90)).length;
  const questions = questionList(items, [], reply && acceptAdvice(text, reply)).slice(0, MAX_QUESTIONS).map((q) => q.text);
  const bad = expected.forbiddenQuestions.filter((p) => questions.some((q) => q.split('\n').pop().toLowerCase().includes(p)));
  console.log(`\nRun ${run}: ${reply ? reply.model : 'rules only'}, ${Date.now() - started} ms, tokens ${JSON.stringify(reply?.usage ?? 'none')}`);
  console.log(`Facts kept: ${expected.facts.length - missed.length}/${expected.facts.length}; in a short item of its own: ${alone}`);
  console.log(`Missed: ${missed.join(', ') || 'none'}; forbidden questions: ${bad.join(', ') || 'none'}`);
  console.log(questions.map((q, i) => `${i + 1}. ${q}`).join('\n'));
}
