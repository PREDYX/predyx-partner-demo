import type { PredyxClient } from '@predyxcom/partner-sdk';

/**
 * Test mode only: a few example markets so the site is not empty on first start. They are made
 * exactly as Admin -> Markets makes them, through `client.markets.create`; nothing on the pages is
 * hard-coded. Turn off with DEMO_SEED_MARKETS=false.
 */
export async function seedMarkets(client: PredyxClient): Promise<number> {
  const existing = await client.markets.list({ status: 'all', limit: 1 });
  if (existing.markets.length) return 0;
  const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString();
  const yesNo = [{ title: 'Yes' }, { title: 'No' }];
  const list = [
    { title: 'Will Bitcoin close above $150k on 31 December?', description: 'Resolves Yes if the daily close on the reference index is above $150,000 on 31 December (UTC).', categories: ['crypto'], outcomes: yesNo, endTime: inDays(34), initialProbabilities: [0.38, 0.62] },
    { title: 'Who wins the Istanbul derby on Sunday?', description: 'Full-time result; extra time does not count.', categories: ['sports'], type: 'multiple' as const, outcomes: [{ title: 'Home' }, { title: 'Draw' }, { title: 'Away' }], endTime: inDays(3), initialProbabilities: [0.46, 0.27, 0.27] },
    { title: 'Will the central bank cut rates at the next meeting?', categories: ['economy'], outcomes: yesNo, endTime: inDays(18), initialProbabilities: [0.56, 0.44] },
    { title: 'Will it snow in Ankara before New Year?', categories: ['weather'], outcomes: yesNo, endTime: inDays(35), initialProbabilities: [0.71, 0.29] },
    { title: 'Will Lightning network capacity reach a new high this year?', categories: ['crypto'], outcomes: yesNo, endTime: inDays(34), initialProbabilities: [0.44, 0.56] },
    { title: 'Best Picture at next year\'s film awards', categories: ['culture'], type: 'multiple' as const, outcomes: [{ title: 'The Long Field' }, { title: 'Glass Harbour' }, { title: 'Northern Lights' }, { title: 'Other' }], endTime: inDays(110), initialProbabilities: [0.34, 0.24, 0.18, 0.24] },
    { title: 'How many rate cuts next year?', categories: ['economy'], type: 'multiple' as const, outcomes: [{ title: '0 cuts' }, { title: '1–2 cuts' }, { title: '3 or more' }], endTime: inDays(400), initialProbabilities: [0.18, 0.47, 0.35] },
    { title: 'Will a new phone launch sell out on day one?', categories: ['tech'], outcomes: yesNo, endTime: inDays(60), initialProbabilities: [0.31, 0.69] },
  ];
  for (const m of list) await client.markets.create({ ...m, liquiditySats: 400_000 });
  return list.length;
}
