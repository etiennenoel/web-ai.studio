/**
 * Query-parameter names for the shareable view. Short, because several of them carry
 * lists, and stable, because they end up in URLs people paste to each other.
 */
export const URL_PARAMS = {
  mode: 'task',
  tab: 'view',
  year: 'year',
  modelled: 'modelled',
  advanced: 'tuner',
  bandLows: 'bands',
  /** Only written when the reader has left a band's ceiling disagreeing with its neighbour. */
  bandHighs: 'bandsTo',
  context: 'ctx',
  weightQuant: 'quant',
  kvQuant: 'kv',
  showMoe: 'moe',
  realised: 'realised',
  overhead: 'overhead',
  audioTokens: 'asrTok',
  flopPerByte: 'flopByte',
  grouping: 'group',
  matrixFilter: 'only',
  matrixMinRam: 'ram',
  matrixSort: 'msort',
  matrixSearch: 'q',
  compare: 'cmp',
  myMachine: 'my',
  explorerSearch: 'dq',
  sort: 'sort',
  horizonClass: 'size',
  goalBand: 'goal',
  horizonYears: 'years',
  horizonCategories: 'cats',
} as const;
