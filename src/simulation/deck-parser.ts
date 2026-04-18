import { DeckList } from '../types';
import { CardRegistry } from '../cards';

/**
 * デッキリストをテキストからパース
 * フォーマット:
 *   4x カード名
 *   4 カード名
 *   カード名 x4
 *   カード名 4
 * 空行やコメント行(#)は無視
 */
export function parseDeckList(text: string, deckName: string = 'Deck'): DeckList {
  const cards = new Map<string, number>();
  const lines = text.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));

  for (const line of lines) {
    let count: number;
    let name: string;

    // "4x カード名" or "4 カード名"
    const prefixMatch = line.match(/^(\d+)\s*x?\s+(.+)$/);
    // "カード名 x4" or "カード名 4"
    const suffixMatch = line.match(/^(.+?)\s+x?(\d+)$/);

    if (prefixMatch) {
      count = parseInt(prefixMatch[1], 10);
      name = prefixMatch[2].trim();
    } else if (suffixMatch) {
      name = suffixMatch[1].trim();
      count = parseInt(suffixMatch[2], 10);
    } else {
      // 枚数指定なし: 1枚
      count = 1;
      name = line;
    }

    if (count < 1 || count > 4) {
      throw new Error(`不正な枚数: "${line}" (1〜4枚)`);
    }

    // カードを解決
    const resolved = CardRegistry.resolve(name);
    const existing = cards.get(resolved.id) ?? 0;
    cards.set(resolved.id, existing + count);
  }

  // 合計枚数チェック
  const total = Array.from(cards.values()).reduce((s, n) => s + n, 0);
  if (total !== 40) {
    throw new Error(`デッキ枚数が40枚ではありません: ${total}枚 (${deckName})`);
  }

  // 各カード4枚以下チェック
  for (const [id, count] of cards) {
    if (count > 4) {
      const def = CardRegistry.getById(id);
      throw new Error(`${def?.name ?? id}が${count}枚入っています（最大4枚）`);
    }
  }

  return { name: deckName, cards };
}

/** DeckListからカードIDリスト（シャッフル前）を生成 */
export function deckListToCardIds(deckList: DeckList): string[] {
  const ids: string[] = [];
  for (const [id, count] of deckList.cards) {
    for (let i = 0; i < count; i++) {
      ids.push(id);
    }
  }
  return ids;
}

/** 未実装カードをチェック */
export function checkMissingCards(text: string): string[] {
  const lines = text.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  const missing: string[] = [];

  for (const line of lines) {
    let name: string;
    const prefixMatch = line.match(/^(\d+)\s*x?\s+(.+)$/);
    const suffixMatch = line.match(/^(.+?)\s+x?(\d+)$/);

    if (prefixMatch) name = prefixMatch[2].trim();
    else if (suffixMatch) name = suffixMatch[1].trim();
    else name = line;

    try {
      CardRegistry.resolve(name);
    } catch {
      missing.push(name);
    }
  }

  return [...new Set(missing)];
}
