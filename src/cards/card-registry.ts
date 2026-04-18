import { CardDefinition } from '../types';

/** カードレジストリ：全カード定義を管理 */
class CardRegistryClass {
  private cards: Map<string, CardDefinition> = new Map();
  private nameIndex: Map<string, string> = new Map(); // name -> id

  register(card: CardDefinition): void {
    if (this.cards.has(card.id)) {
      throw new Error(`カードID重複: ${card.id}`);
    }
    this.cards.set(card.id, card);
    this.nameIndex.set(card.name, card.id);
    if (card.nameEn) {
      this.nameIndex.set(card.nameEn, card.id);
    }
  }

  registerAll(cards: CardDefinition[]): void {
    for (const card of cards) {
      this.register(card);
    }
  }

  getById(id: string): CardDefinition | undefined {
    return this.cards.get(id);
  }

  getByName(name: string): CardDefinition | undefined {
    const id = this.nameIndex.get(name);
    if (id) return this.cards.get(id);
    // 部分一致検索
    for (const [registeredName, cardId] of this.nameIndex) {
      if (registeredName.includes(name) || name.includes(registeredName)) {
        return this.cards.get(cardId);
      }
    }
    return undefined;
  }

  /** 名前またはIDでカードを取得。見つからなければエラー */
  resolve(nameOrId: string): CardDefinition {
    const card = this.getById(nameOrId) ?? this.getByName(nameOrId);
    if (!card) {
      throw new Error(`未実装カード: "${nameOrId}"`);
    }
    return card;
  }

  getAllCards(): CardDefinition[] {
    return [...this.cards.values()];
  }

  /** 未実装カードのチェック */
  findMissing(names: string[]): string[] {
    return names.filter(name => {
      try {
        this.resolve(name);
        return false;
      } catch {
        return true;
      }
    });
  }
}

export const CardRegistry = new CardRegistryClass();
