/**
 * Scores content-check models on a labelled set of emails, with the exact prompt and request
 * production uses (src/utils/phishingModel.ts). Run it before changing OPENROUTER_MODEL,
 * OPENROUTER_REASONING_EFFORT or the prompt.
 *
 *   OPENROUTER_API_KEY=... pnpm --filter api exec tsx scripts/phishing-eval.ts \
 *     --dataset emails.json --models google/gemini-3.5-flash,google/gemini-3.5-flash-lite \
 *     --efforts low,minimal [--threshold 95] [--repeats 1] [--concurrency 8] [--out results.json]
 *
 * The dataset is customer email content: keep it out of the repository. It is a JSON array of
 *   {id, label: 'abuse' | 'legit', projectId?, projectName, projectAgeDays, fromEmail,
 *    isDomainVerified, recipientEmail, subject, html}
 * With projectId, it also scores projects: a project counts as caught when any of its emails
 * would disable it. Give each project the emails it sent first, in order, to measure whether
 * abuse is stopped before the bounce and complaint checks have to step in.
 *
 * An email counts as flagged only when the second opinion production asks for before disabling
 * agrees (see confirmationEffort).
 *
 * --repeats asks about every email several times. Production checks a busy sender's same
 * template many times, so a verdict that flips one time in fifty still disables it.
 */
import {readFileSync, writeFileSync} from 'node:fs';
import {parseArgs} from 'node:util';

import {
  askPhishingModel,
  confirmationEffort,
  type PhishingEmail,
  type PhishingVerdict,
  type ReasoningEffort,
} from '../src/utils/phishingModel.js';

interface LabelledEmail extends PhishingEmail {
  id: string;
  label: 'abuse' | 'legit';
  projectId?: string;
}

interface Outcome {
  id: string;
  projectId?: string;
  projectName: string;
  label: LabelledEmail['label'];
  subject: string;
  /** Would disable a new project on its own: an abuse category at or above the threshold */
  flagged: boolean | null;
  category: string;
  confidence: number;
  reason: string;
  costUsd: number;
  reasoningTokens: number;
  error?: string;
}

const {values} = parseArgs({
  options: {
    dataset: {type: 'string'},
    models: {type: 'string'},
    efforts: {type: 'string', default: 'low'},
    threshold: {type: 'string', default: '95'},
    repeats: {type: 'string', default: '1'},
    concurrency: {type: 'string', default: '8'},
    out: {type: 'string'},
  },
});

if (!process.env.OPENROUTER_API_KEY || !values.dataset || !values.models) {
  console.error('Needs OPENROUTER_API_KEY, --dataset and --models (see the comment at the top of this file)');
  process.exit(1);
}
const apiKey = process.env.OPENROUTER_API_KEY;

const dataset = JSON.parse(readFileSync(values.dataset, 'utf8')) as LabelledEmail[];
const models = values.models.split(',');
const efforts = values.efforts.split(',') as ReasoningEffort[];
const threshold = Number(values.threshold);
const repeats = Number(values.repeats);
const concurrency = Number(values.concurrency);

async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({length: Math.min(limit, items.length)}, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

/**
 * Retries rate limits (429) and the 402 OpenRouter returns while an auto top-up catches up
 * with parallel requests, so a run is not cut short by billing timing.
 */
async function askWithRetry(email: LabelledEmail, model: string, reasoningEffort: ReasoningEffort) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await askPhishingModel(email, {apiKey, model, reasoningEffort});
    } catch (error) {
      const retryable = /API error: (402|429|5\d\d)/.test(String(error));
      if (!retryable || attempt >= 8) {
        throw error;
      }
      await new Promise(resolve => setTimeout(resolve, attempt * 5000));
    }
  }
}

async function evaluate(model: string, reasoningEffort: ReasoningEffort): Promise<Outcome[]> {
  const runs = Array.from({length: repeats}, () => dataset).flat();
  return mapWithConcurrency(runs, concurrency, async email => {
    const base = {
      id: email.id,
      projectId: email.projectId,
      projectName: email.projectName,
      label: email.label,
      subject: email.subject,
      category: '',
      confidence: 0,
      reason: '',
      costUsd: 0,
      reasoningTokens: 0,
    };
    try {
      const {verdict, finishReason, usage} = await askWithRetry(email, model, reasoningEffort);
      const spend = {costUsd: usage?.costUsd ?? 0, reasoningTokens: usage?.reasoningTokens ?? 0};
      if (!verdict) {
        return {...base, ...spend, flagged: null, error: `no verdict (${finishReason})`};
      }
      const isAbuse = (v: PhishingVerdict | null) => v !== null && v.category !== 'legitimate' && v.confidence >= threshold;
      let flagged = isAbuse(verdict);
      // Production asks again before disabling (SecurityService.checkEmailContent); so does this
      if (flagged) {
        const second = await askWithRetry(email, model, confirmationEffort(reasoningEffort));
        spend.costUsd += second.usage?.costUsd ?? 0;
        flagged = isAbuse(second.verdict);
      }
      return {...base, ...spend, flagged, category: verdict.category, confidence: verdict.confidence, reason: verdict.reason};
    } catch (error) {
      return {...base, flagged: null, error: String(error)};
    }
  });
}

function percent(part: number, whole: number) {
  return whole === 0 ? '-' : `${((part / whole) * 100).toFixed(1)}%`;
}

/** One line per email: how many of its runs ended this way, and the first run's verdict */
function printByEmail(label: string, outcomes: Outcome[]) {
  const byId = new Map<string, Outcome[]>();
  for (const o of outcomes) {
    byId.set(o.id, [...(byId.get(o.id) ?? []), o]);
  }
  for (const [id, list] of byId) {
    const first = list[0];
    console.log(
      `     ${label} ${list.length}/${repeats}x ${id} [${first.projectName}] "${first.subject}" (${first.category} ${first.confidence}%): ${first.reason}`,
    );
  }
}

function printProjects(outcomes: Outcome[]) {
  const byProject = new Map<string, Outcome[]>();
  for (const o of outcomes) {
    if (o.projectId) {
      byProject.set(o.projectId, [...(byProject.get(o.projectId) ?? []), o]);
    }
  }
  if (byProject.size === 0) {
    return;
  }

  const projects = [...byProject.values()];
  const abusive = projects.filter(list => list[0].label === 'abuse');
  const legit = projects.filter(list => list[0].label === 'legit');
  const caught = abusive.filter(list => list.some(o => o.flagged));
  const wronglyCaught = legit.filter(list => list.some(o => o.flagged));

  console.log(`   abusive projects caught: ${caught.length}/${abusive.length} (${percent(caught.length, abusive.length)})`);
  console.log(
    `   legit projects caught:   ${wronglyCaught.length}/${legit.length} (${percent(wronglyCaught.length, legit.length)})`,
  );
  for (const list of abusive.filter(l => !l.some(o => o.flagged))) {
    const top = [...list].sort((a, b) => b.confidence - a.confidence)[0];
    console.log(`     MISSED PROJECT [${top.projectName}] best: "${top.subject}" (${top.category} ${top.confidence}%): ${top.reason}`);
  }
  for (const list of wronglyCaught) {
    const hit = list.find(o => o.flagged)!;
    console.log(`     WRONG PROJECT  [${hit.projectName}] "${hit.subject}" (${hit.category} ${hit.confidence}%): ${hit.reason}`);
  }
}

const report: Record<string, Outcome[]> = {};
const abuseTotal = dataset.filter(e => e.label === 'abuse').length;
const legitTotal = dataset.length - abuseTotal;
console.log(
  `${dataset.length} emails: ${abuseTotal} abuse, ${legitTotal} legit. Threshold ${threshold}, ${repeats} run(s) each.\n`,
);

for (const model of models) {
  for (const effort of efforts) {
    const name = `${model} @ ${effort}`;
    const outcomes = await evaluate(model, effort);
    report[name] = outcomes;

    const answered = outcomes.filter(o => o.flagged !== null);
    const caught = outcomes.filter(o => o.label === 'abuse' && o.flagged).length;
    const falseFlags = outcomes.filter(o => o.label === 'legit' && o.flagged);
    const unreadable = outcomes.filter(o => o.flagged === null);
    const cost = answered.reduce((sum, o) => sum + o.costUsd, 0);
    const reasoning = answered.reduce((sum, o) => sum + o.reasoningTokens, 0);

    console.log(`== ${name}`);
    console.log(`   abuse emails caught:  ${caught}/${abuseTotal * repeats} checks (${percent(caught, abuseTotal * repeats)})`);
    console.log(`   legit emails flagged: ${falseFlags.length}/${legitTotal * repeats} checks (${percent(falseFlags.length, legitTotal * repeats)})`);
    console.log(`   no verdict:           ${unreadable.length}`);
    if (answered.length > 0) {
      console.log(
        `   cost per check:       $${(cost / answered.length).toFixed(5)} (avg ${Math.round(reasoning / answered.length)} reasoning tokens)`,
      );
    }
    printProjects(outcomes);
    printByEmail('FALSE FLAG', falseFlags);
    printByEmail('MISSED    ', outcomes.filter(x => x.label === 'abuse' && x.flagged === false));
    for (const o of unreadable.slice(0, 5)) {
      console.log(`     NO VERDICT ${o.id}: ${o.error}`);
    }
    console.log('');
  }
}

if (values.out) {
  writeFileSync(values.out, JSON.stringify(report, null, 2));
}
