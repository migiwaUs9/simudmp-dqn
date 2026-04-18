export const CARD_INDICES = {
  'emrakul': 0,
  'gail_vesper': 1,
  'ziek_nachtfalter': 2,
  'dedekabra': 3,
  'deathmatch_beetle': 4,
  'jumbo_lapadice': 5,
  'bont_plantbo': 6,
  'corenkoko_tank': 7,
  'komorokishi': 8,
  'memento_shrine': 9,
  'yoru_no_kottsuna': 10,
  'ichigocchi_tank': 11,
};

export const ACTION_SPACE_SIZE = 14;
export const ACTION_PASS = 12;
export const ACTION_TWINPACT_SPELL = 13;

/** カードIDからインデックスを取得 */
export function getCardIndex(id: string): number {
  return CARD_INDICES[id as keyof typeof CARD_INDICES] ?? -1;
}
