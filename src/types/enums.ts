/** 文明 */
export enum Civilization {
  LIGHT = 'light',
  WATER = 'water',
  DARKNESS = 'darkness',
  FIRE = 'fire',
  NATURE = 'nature',
  ZERO = 'zero', // 無色（エムラクール用）
}

/** カードタイプ */
export enum CardType {
  CREATURE = 'creature',
  SPELL = 'spell',
  EVOLUTION_CREATURE = 'evolution_creature',
  CROSS_GEAR = 'cross_gear',
  D2_FIELD = 'd2_field', // D2フィールド（バトルゾーン7枠を消費）
}

/** 種族 */
export enum Race {
  // Light
  ANGEL_COMMAND = 'angel_command',
  BERSERKER = 'berserker',
  GUARDIAN = 'guardian',
  INITIATE = 'initiate',
  LIGHT_BRINGER = 'light_bringer',
  MECHA_THUNDER = 'mecha_thunder',
  RAINBOW_PHANTOM = 'rainbow_phantom',
  // Water
  CYBER_COMMAND = 'cyber_command',
  CYBER_LORD = 'cyber_lord',
  CYBER_VIRUS = 'cyber_virus',
  FISH = 'fish',
  GEL_FISH = 'gel_fish',
  LEVIATHAN = 'leviathan',
  LIQUID_PEOPLE = 'liquid_people',
  MERFOLK = 'merfolk',
  // Darkness
  BRAIN_JACKER = 'brain_jacker',
  CHIMERA = 'chimera',
  DARK_LORD = 'dark_lord',
  DEATH_PUPPET = 'death_puppet',
  DEMON_COMMAND = 'demon_command',
  GHOST = 'ghost',
  HEDRIAN = 'hedrian',
  LIVING_DEAD = 'living_dead',
  PANDORAS_BOX = 'pandoras_box',
  PARASITE_WORM = 'parasite_worm',
  MAFIA_GANG = 'mafia_gang',
  MAGIC_TOOL = 'magic_tool',
  MASTER_DOLSZAKU = 'master_dolszaku',
  // Fire
  ARMORED_DRAGON = 'armored_dragon',
  ARMORED_WYVERN = 'armored_wyvern',
  ARMORLOID = 'armorloid',
  DRAGONOID = 'dragonoid',
  HUMAN = 'human',
  FIRE_BIRD = 'fire_bird',
  MACHINE_EATER = 'machine_eater',
  ROCK_BEAST = 'rock_beast',
  XENOPARTS = 'xenoparts',
  BEAT_JOCKEY = 'beat_jockey',
  OUTRAGE = 'outrage',
  // Nature
  BEAST_FOLK = 'beast_folk',
  COLONY_BEETLE = 'colony_beetle',
  EARTH_DRAGON = 'earth_dragon',
  GIANT = 'giant',
  GIANT_INSECT = 'giant_insect',
  HORNED_BEAST = 'horned_beast',
  MYSTERY_TOTEM = 'mystery_totem',
  SNOW_FAERIE = 'snow_faerie',
  TREE_FOLK = 'tree_folk',
  WILD_VEGGIES = 'wild_veggies',
  // Multi / Special
  PHOENIX = 'phoenix',
  TYRANNO_DRAKE = 'tyranno_drake',
  DRAGON_ZOMBIE = 'dragon_zombie',
  SURVIVOR = 'survivor',
  // Gail Vesper set
  GRANSECT = 'gransect',
  ELDRAZI = 'eldrazi',
  ZENITH = 'zenith',
}

/** キーワード能力 */
export enum Keyword {
  BLOCKER = 'blocker',
  SPEED_ATTACKER = 'speed_attacker',
  DOUBLE_BREAKER = 'double_breaker',
  TRIPLE_BREAKER = 'triple_breaker',
  WORLD_BREAKER = 'world_breaker',
  SLAYER = 'slayer',
  SHIELD_TRIGGER = 'shield_trigger',
  POWER_ATTACKER = 'power_attacker',
  UNTOUCHABLE = 'untouchable',
  SILENT_SKILL = 'silent_skill',
  NINJA_STRIKE = 'ninja_strike',
  MANA_ARMS = 'mana_arms',
  METEORBURN = 'meteorburn',
  ATTACK_CANNOT_BE_BLOCKED = 'attack_cannot_be_blocked',
  CANNOT_ATTACK_PLAYERS = 'cannot_attack_players',
  CANNOT_ATTACK_CREATURES = 'cannot_attack_creatures',
  CANNOT_ATTACK = 'cannot_attack',
  ATTACK_EACH_TURN = 'attack_each_turn',
  CANNOT_UNTAP_START_OF_TURN = 'cannot_untap_start_of_turn',
  CANNOT_ATTACK_UNLESS_OTHER_ATTACKS = 'cannot_attack_unless_other_attacks',
  // Gail Vesper set
  QUAD_BREAKER = 'quad_breaker',
  ETERNAL_OMEGA = 'eternal_omega', // バトルゾーンを離れる時、手札に戻る
  GUARDMAN = 'guardman',          // ブロッカー類似（実装上は攻撃不可で代用）
  MACH_FIGHTER = 'mach_fighter',  // バトルゾーン登場時にバトル可
}

/** ゲームフェーズ */
export enum GamePhase {
  GAME_START = 'game_start',
  UNTAP = 'untap',
  DRAW = 'draw',
  MANA_CHARGE = 'mana_charge',
  MAIN = 'main',
  ATTACK = 'attack',
  BLOCK = 'block',
  END_OF_TURN = 'end_of_turn',
  GAME_OVER = 'game_over',
}

/** 勝利理由 */
export enum WinReason {
  DIRECT_ATTACK = 'direct_attack',
  DECK_OUT = 'deck_out',
}

/** ゾーン */
export enum Zone {
  DECK = 'deck',
  HAND = 'hand',
  MANA_ZONE = 'manaZone',
  BATTLE_ZONE = 'battleZone',
  SHIELD_ZONE = 'shieldZone',
  GRAVEYARD = 'graveyard',
}
