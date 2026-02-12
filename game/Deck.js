// UK Payroll themed UNO Deck
// Colors: hmrc-red, paye-blue, p45-green, pension-gold
// Types: number, skip, reverse, draw2, wild, wild4, power

let cardIdCounter = 0;

const COLORS = ['hmrc-red', 'paye-blue', 'p45-green', 'pension-gold'];

const COLOR_DISPLAY = {
  'hmrc-red': 'HMRC Red',
  'paye-blue': 'PAYE Blue',
  'p45-green': 'P45 Green',
  'pension-gold': 'Pension Gold',
};

const COLOR_EMOJI = {
  'hmrc-red': '🔴',
  'paye-blue': '🔵',
  'p45-green': '🟢',
  'pension-gold': '🟡',
};

// Payroll-themed number card names
const NUMBER_LABELS = {
  0: 'Zero Hours',
  1: 'Tax Code 1257L',
  2: 'Double Time',
  3: 'P3 Form',
  4: 'Week 4 Month 1',
  5: 'Working Days',
  6: 'April 6th',
  7: 'P7X Notice',
  8: 'Payslip Day',
  9: 'P9 Tax Code',
};

const NUMBER_FLAVOR = {
  0: 'Zero hours contract... classic!',
  1: 'The most famous tax code in Britain',
  2: 'Double time on Bank Holidays!',
  3: 'Yet another HMRC form...',
  4: 'Emergency tax basis!',
  5: 'Mon to Fri, the grind never stops',
  6: 'New tax year, new me!',
  7: 'HMRC says no tax return needed',
  8: 'Money day! Check your payslip!',
  9: 'Your employer got your tax code',
};

const NUMBER_EMOJI = {
  0: '📋', 1: '🏛️', 2: '💰', 3: '📝', 4: '⚠️',
  5: '🏢', 6: '📅', 7: '✉️', 8: '💷', 9: '📨',
};

const ACTION_CARDS = {
  skip: {
    label: 'Bank Holiday',
    emoji: '🏖️',
    flavorText: 'Sorry mate, the office is closed!',
  },
  reverse: {
    label: 'HMRC Audit',
    emoji: '🔄',
    flavorText: 'Everyone reverse! HMRC is checking the books!',
  },
  draw2: {
    label: 'Emergency Tax',
    emoji: '💸',
    flavorText: 'Oops! Wrong tax code — draw 2!',
  },
};

const WILD_CARDS = {
  wild: {
    label: 'Budget Day',
    emoji: '🎩',
    flavorText: 'The Chancellor speaks! Pick any colour!',
  },
  wild4: {
    label: 'IR35 Investigation',
    emoji: '🕵️',
    flavorText: 'Off-payroll working rules! Draw 4!',
  },
};

const POWER_CARDS = {
  'power-gift': {
    label: 'Redundancy Package',
    emoji: '📦',
    flavorText: "Here's your severance — have a card on me!",
    description: 'Give one of your cards to an opponent',
  },
  'power-spy': {
    label: 'HMRC Inspection',
    emoji: '🔍',
    flavorText: "We need to see ALL your records, please!",
    description: "See an opponent's entire hand",
  },
  'power-antiuno': {
    label: 'Late Filing Penalty',
    emoji: '⏰',
    flavorText: 'You filed late! Your UNO is revoked!',
    description: 'Revoke UNO status from a player',
  },
  'power-steal': {
    label: 'Tax Rebate',
    emoji: '🤑',
    flavorText: "HMRC owes YOU money for once!",
    description: "Steal a random card from an opponent",
  },
};

function createCard(color, value, type, extra = {}) {
  cardIdCounter++;
  return {
    id: `card-${cardIdCounter}`,
    color,
    value,
    type,
    label: extra.label || String(value),
    emoji: extra.emoji || '',
    flavorText: extra.flavorText || '',
    description: extra.description || '',
  };
}

function createDeck() {
  cardIdCounter = 0;
  const deck = [];

  // Number cards: one 0 per color, two of each 1-9 per color
  for (const color of COLORS) {
    // One zero
    deck.push(createCard(color, 0, 'number', {
      label: NUMBER_LABELS[0],
      emoji: NUMBER_EMOJI[0],
      flavorText: NUMBER_FLAVOR[0],
    }));

    // Two of each 1-9
    for (let n = 1; n <= 9; n++) {
      for (let i = 0; i < 2; i++) {
        deck.push(createCard(color, n, 'number', {
          label: NUMBER_LABELS[n],
          emoji: NUMBER_EMOJI[n],
          flavorText: NUMBER_FLAVOR[n],
        }));
      }
    }

    // Two of each action card per color
    for (const [actionType, info] of Object.entries(ACTION_CARDS)) {
      for (let i = 0; i < 2; i++) {
        deck.push(createCard(color, actionType, actionType, info));
      }
    }
  }

  // Wild cards: 4 of each
  for (let i = 0; i < 4; i++) {
    deck.push(createCard('wild', 'wild', 'wild', WILD_CARDS.wild));
    deck.push(createCard('wild', 'wild4', 'wild4', WILD_CARDS.wild4));
  }

  // Power cards: 1 of each
  for (const [powerType, info] of Object.entries(POWER_CARDS)) {
    deck.push(createCard('power', powerType, 'power', info));
  }

  return deck;
}

// Fisher-Yates shuffle
function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

module.exports = {
  createDeck,
  shuffle,
  COLORS,
  COLOR_DISPLAY,
  COLOR_EMOJI,
  POWER_CARDS,
  ACTION_CARDS,
  WILD_CARDS,
  NUMBER_LABELS,
};
