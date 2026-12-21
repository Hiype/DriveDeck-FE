import { readFile } from 'node:fs/promises';
import type { MarketFilterCriteria } from '@/src/types';
import {
  evaluateMarketFeedShortlist,
  type MarketFeedShortlistReplayCase,
} from '@/src/lib/server/marketFeedShortlistEvaluation';
import type {
  FilterUsageSignal,
  PreferenceVote,
  RecommendationCandidate,
} from '@/src/lib/server/marketRecommendations';

function record(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object`);
  }
  return value as Record<string, unknown>;
}

function date(value: unknown, label: string): Date {
  if (typeof value !== 'string') throw new TypeError(`${label} must be an ISO date string`);
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) throw new TypeError(`${label} is not a valid date`);
  return parsed;
}

function records(value: unknown, label: string): Record<string, unknown>[] {
  if (!Array.isArray(value)) throw new TypeError(`${label} must be an array`);
  return value.map((item, index) => record(item, `${label}[${index}]`));
}

function parseReplayCase(value: unknown, index: number): MarketFeedShortlistReplayCase {
  const input = record(value, `cases[${index}]`);
  if (typeof input.name !== 'string' || input.name.trim().length === 0) {
    throw new TypeError(`cases[${index}].name must be a non-empty string`);
  }

  const filterSignals = records(input.filterSignals ?? [], `cases[${index}].filterSignals`)
    .map((signal, signalIndex) => ({
      ...signal,
      appliedAt: date(signal.appliedAt, `cases[${index}].filterSignals[${signalIndex}].appliedAt`),
    } as unknown as FilterUsageSignal));
  const votes = records(input.votes ?? [], `cases[${index}].votes`)
    .map((vote, voteIndex) => ({
      ...vote,
      updatedAt: date(vote.updatedAt, `cases[${index}].votes[${voteIndex}].updatedAt`),
    } as unknown as PreferenceVote));
  const candidates = records(input.candidates, `cases[${index}].candidates`)
    .map((candidate, candidateIndex) => ({
      ...candidate,
      firstSeenAt: date(candidate.firstSeenAt, `cases[${index}].candidates[${candidateIndex}].firstSeenAt`),
      ssComCreatedAt: candidate.ssComCreatedAt === null || candidate.ssComCreatedAt === undefined
        ? null
        : date(candidate.ssComCreatedAt, `cases[${index}].candidates[${candidateIndex}].ssComCreatedAt`),
    } as unknown as RecommendationCandidate));

  return {
    name: input.name,
    createdAt: date(input.createdAt, `cases[${index}].createdAt`),
    sharedSignalSnapshotAt: input.sharedSignalSnapshotAt === null || input.sharedSignalSnapshotAt === undefined
      ? null
      : date(input.sharedSignalSnapshotAt, `cases[${index}].sharedSignalSnapshotAt`),
    filters: (input.filters ?? {}) as MarketFilterCriteria,
    votes,
    filterSignals,
    candidates,
  };
}

async function main(): Promise<void> {
  const inputPath = process.argv[2];
  if (!inputPath || inputPath === '--help' || inputPath === '-h') {
    console.log([
      'Usage: npm run market-feed:evaluate -- <snapshot.json>',
      'Input: { "cases": [{ "name", "createdAt", "sharedSignalSnapshotAt", "filters", "votes", "filterSignals", "candidates" }] }',
      'Candidates must be the full eligible catalog for that user/filter/session time, before the 4,000-row scan and 1,000-row shortlist.',
      'Dates must be ISO strings. The evaluator is offline and does not connect to PostgreSQL.',
    ].join('\n'));
    return;
  }

  const input = JSON.parse(await readFile(inputPath, 'utf8')) as unknown;
  const root = record(input, 'input');
  const rawCases = records(root.cases, 'cases');
  if (rawCases.length === 0) throw new TypeError('cases must contain at least one replay case');

  const results = rawCases.map((replayCase, index) =>
    evaluateMarketFeedShortlist(parseReplayCase(replayCase, index)));
  process.stdout.write(`${JSON.stringify({ results }, null, 2)}\n`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Market feed shortlist evaluation failed: ${message}`);
  process.exitCode = 1;
});