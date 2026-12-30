// Lists what is wrong with one analysis for one scenario. An empty list passes.
import { clientMessage, clientQuestions } from '../../public/js/engine.js';

export function grade(scenario, analysis) {
  const fail = [];
  const questions = analysis.questions;
  const asked = [...questions, ...analysis.conflicts].map((q) => `${q.topic} ${q.context ?? ''} ${q.recommendation ?? ''} ${q.question}`).join('\n');
  const raised = asked;
  const of = (...kinds) => analysis.findings.filter((f) => kinds.includes(f.kind)).map((f) => `${f.quote} ${f.statement}`).join('\n');
  const required = of('confirmed', 'implied', 'existing_asset', 'client_responsibility', 'developer_responsibility');
  const has = (list, text, label) => (list ?? []).forEach((p) => { if (!p.test(text)) fail.push(`${label}: ${p}`); });

  has(scenario.confirmed, of('confirmed', 'existing_asset', 'client_responsibility', 'exclusion'), 'not confirmed');
  has(scenario.approximate, of('approximate'), 'not marked approximate');
  has(scenario.excluded, of('exclusion'), 'not marked excluded');
  has(scenario.ask, raised, 'not raised');
  for (const p of scenario.never ?? []) if (p.test(`${asked}\n${required}`)) fail.push(`should not appear: ${p}`);
  if (scenario.unapproved?.test(of('confirmed'))) fail.push('unapproved figure listed as confirmed');
  if (scenario.conflicts === 0 && analysis.conflicts.length) fail.push('invented a conflict');
  if (scenario.conflicts > analysis.conflicts.length) fail.push(`found ${analysis.conflicts.length} of ${scenario.conflicts} conflicts`);
  if (clientQuestions(analysis).length > (scenario.maxQuestions ?? Infinity)) fail.push('too many questions');
  if (questions.some((q) => !q.recommendation)) fail.push('question without a recommendation');
  if (questions.some((q) => /what should (the )?[\w ]{0,20}(form|pages?)\b/i.test(q.question))) fail.push('generic question');
  if (analysis.warnings.length) fail.push('quality warnings present');
  for (const d of analysis.decisions.filter((x) => x.owner !== 'developer')) {
    if (!d.ifPostponed && !d.impact) fail.push(`no impact explained: ${d.title}`);
    if (/\b(which|what) (database|framework|backend|server)\b/i.test(d.question)) fail.push('technical choice asked of the client');
  }
  const risks = analysis.risks.map((r) => `${r.issue} ${r.why}`).join('\n');
  if (scenario.noRisk?.test(risks)) fail.push('unsupported budget risk');
  if (scenario.notReady && /^Ready/.test(analysis.readiness.status) && !analysis.readiness.status.includes('assumptions')) fail.push('readiness too high');
  if (scenario.ready && !/^Ready/.test(analysis.readiness.status)) fail.push('readiness too low');
  // The client message and the brief come from one list; internal notes must not leak.
  const message = clientMessage(analysis);
  if (analysis.risks.some((r) => message.includes(r.issue))) fail.push('internal risk in client message');
  return fail;
}
