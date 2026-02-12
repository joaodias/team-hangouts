// ============================================================
// game-ui.js — Card rendering, animations, and UI helpers
// ============================================================

const COLOR_MAP = {
  'hmrc-red': { bg: '#d32f2f', text: '#fff', label: 'HMRC Red', glow: '#ff5252' },
  'paye-blue': { bg: '#1565c0', text: '#fff', label: 'PAYE Blue', glow: '#42a5f5' },
  'p45-green': { bg: '#2e7d32', text: '#fff', label: 'P45 Green', glow: '#66bb6a' },
  'pension-gold': { bg: '#f9a825', text: '#1a1a2e', label: 'Pension Gold', glow: '#ffee58' },
  'wild': { bg: '#6a1b9a', text: '#fff', label: 'Wild', glow: '#ab47bc' },
  'power': { bg: '#ff6f00', text: '#fff', label: 'Power', glow: '#ffa726' },
};

// Text-based icons for special cards (no emojis on cards)
const TYPE_ICONS = {
  number: '',
  skip: 'SKIP',
  reverse: 'REV',
  draw2: '+2',
  wild: 'WILD',
  wild4: '+4',
  power: 'PWR',
};

// Short power card icon text
const POWER_ICONS = {
  'power-gift': 'GIFT',
  'power-spy': 'SPY',
  'power-antiuno': 'ANTI',
  'power-steal': 'STEAL',
};

function createCardElement(card, options = {}) {
  const { clickable = false, small = false, selected = false, faceDown = false } = options;

  const el = document.createElement('div');
  el.className = `card ${small ? 'card-small' : ''} ${clickable ? 'card-clickable' : ''} ${selected ? 'card-selected' : ''}`;
  el.dataset.cardId = card.id;

  if (faceDown) {
    el.classList.add('card-back');
    el.innerHTML = `
      <div class="card-back-design">
        <span class="card-back-text">HMRC</span>
      </div>
    `;
    return el;
  }

  const colorInfo = COLOR_MAP[card.color] || COLOR_MAP['wild'];
  el.style.setProperty('--card-bg', colorInfo.bg);
  el.style.setProperty('--card-text', colorInfo.text);
  el.style.setProperty('--card-glow', colorInfo.glow);
  el.classList.add(`card-type-${card.type}`);

  // Determine what to show: big number for number cards, big text icon for specials
  let bigDisplay = '';
  let cornerDisplay = '';
  if (card.type === 'number') {
    bigDisplay = String(card.value);
    cornerDisplay = String(card.value);
  } else if (card.type === 'power') {
    bigDisplay = POWER_ICONS[card.value] || 'PWR';
    cornerDisplay = bigDisplay;
  } else {
    bigDisplay = TYPE_ICONS[card.type] || '?';
    cornerDisplay = bigDisplay;
  }

  el.innerHTML = `
    <div class="card-inner">
      <div class="card-corner card-corner-top">
        <span class="card-corner-value">${cornerDisplay}</span>
      </div>
      <div class="card-center">
        <span class="card-big-value">${bigDisplay}</span>
        <span class="card-label">${card.label}</span>
      </div>
      <div class="card-corner card-corner-bottom">
        <span class="card-corner-value">${cornerDisplay}</span>
      </div>
    </div>
  `;

  return el;
}

function renderHand(hand, container, onCardClick) {
  container.innerHTML = '';
  const totalCards = hand.length;

  hand.forEach((card, index) => {
    const el = createCardElement(card, { clickable: true });

    // Fan effect: spread cards in an arc
    const centerOffset = index - (totalCards - 1) / 2;
    const rotation = centerOffset * 3; // degrees
    const yOffset = Math.abs(centerOffset) * 4; // pixels

    el.style.setProperty('--fan-rotate', `${rotation}deg`);
    el.style.setProperty('--fan-y', `${yOffset}px`);
    el.style.setProperty('--card-index', index);
    el.style.zIndex = index;

    el.addEventListener('click', () => onCardClick(card));
    el.addEventListener('mouseenter', () => {
      el.style.zIndex = 100;
    });
    el.addEventListener('mouseleave', () => {
      el.style.zIndex = index;
    });

    container.appendChild(el);
  });
}

function renderTopCard(card, container) {
  container.innerHTML = '';
  if (!card) return;
  const el = createCardElement(card);
  el.classList.add('top-card');
  container.appendChild(el);
}

function renderOpponents(players, myId, currentPlayerId) {
  const container = document.getElementById('opponents-area');
  container.innerHTML = '';

  const opponents = players.filter(p => p.id !== myId);

  opponents.forEach(opponent => {
    const el = document.createElement('div');
    el.className = `opponent ${opponent.id === currentPlayerId ? 'opponent-active' : ''} ${!opponent.connected ? 'opponent-disconnected' : ''}`;
    el.dataset.playerId = opponent.id;

    const cards = [];
    for (let i = 0; i < Math.min(opponent.cardCount, 10); i++) {
      cards.push('<div class="mini-card"></div>');
    }
    const extraCards = opponent.cardCount > 10 ? `<span class="extra-count">+${opponent.cardCount - 10}</span>` : '';

    el.innerHTML = `
      <div class="opponent-name">${escapeHtml(opponent.name)} ${opponent.calledUno ? '<span class="uno-badge">UNO!</span>' : ''}</div>
      <div class="opponent-cards">
        ${cards.join('')}
        ${extraCards}
      </div>
      <div class="opponent-count">${opponent.cardCount} card${opponent.cardCount !== 1 ? 's' : ''}</div>
      ${opponent.calledUno ? `<button class="challenge-btn pixel-btn-sm" data-target="${opponent.id}">Challenge UNO!</button>` : ''}
    `;

    container.appendChild(el);
  });
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  // Trigger animation
  requestAnimationFrame(() => toast.classList.add('toast-show'));

  setTimeout(() => {
    toast.classList.remove('toast-show');
    toast.classList.add('toast-hide');
    setTimeout(() => toast.remove(), 400);
  }, 4000);
}

function showColorPicker(callback) {
  const modal = document.getElementById('color-modal');
  modal.classList.remove('hidden');

  const buttons = modal.querySelectorAll('.color-option');
  const handler = (e) => {
    const color = e.currentTarget.dataset.color;
    modal.classList.add('hidden');
    buttons.forEach(b => b.removeEventListener('click', handler));
    callback(color);
  };

  buttons.forEach(b => {
    b.removeEventListener('click', handler);
    b.addEventListener('click', handler);
  });
}

function showPowerTargetPicker(players, myId, powerType, callback) {
  const modal = document.getElementById('power-modal');
  const titleEl = document.getElementById('power-modal-title');
  const listEl = document.getElementById('power-target-list');
  const giftSection = document.getElementById('gift-card-select');

  giftSection.classList.add('hidden');

  const titles = {
    'power-gift': '📦 Redundancy Package — Choose recipient:',
    'power-spy': '🔍 HMRC Inspection — Choose who to inspect:',
    'power-antiuno': '⏰ Late Filing Penalty — Choose target:',
    'power-steal': '🤑 Tax Rebate — Choose who to tax:',
  };

  titleEl.textContent = titles[powerType] || 'Choose target:';
  listEl.innerHTML = '';

  const opponents = players.filter(p => p.id !== myId && p.connected);

  // For anti-UNO, only show players who called UNO
  const validTargets = powerType === 'power-antiuno'
    ? opponents.filter(p => p.calledUno)
    : opponents;

  if (validTargets.length === 0) {
    listEl.innerHTML = '<p class="no-targets">No valid targets!</p>';
    setTimeout(() => modal.classList.add('hidden'), 1500);
    callback(null);
    return;
  }

  validTargets.forEach(opponent => {
    const btn = document.createElement('button');
    btn.className = 'pixel-btn target-btn';
    btn.textContent = opponent.name;
    btn.addEventListener('click', () => {
      modal.classList.add('hidden');
      callback(opponent.id);
    });
    listEl.appendChild(btn);
  });

  modal.classList.remove('hidden');
}

function showGiftCardPicker(hand, callback) {
  const modal = document.getElementById('power-modal');
  const giftSection = document.getElementById('gift-card-select');
  const optionsEl = document.getElementById('gift-card-options');

  giftSection.classList.remove('hidden');
  optionsEl.innerHTML = '';

  hand.forEach(card => {
    const el = createCardElement(card, { clickable: true, small: true });
    el.addEventListener('click', () => {
      modal.classList.add('hidden');
      giftSection.classList.add('hidden');
      callback(card.id);
    });
    optionsEl.appendChild(el);
  });
}

function showSpyReveal(targetName, hand) {
  const modal = document.getElementById('spy-modal');
  const titleEl = document.getElementById('spy-modal-title');
  const displayEl = document.getElementById('spy-hand-display');

  titleEl.textContent = `🔍 ${targetName}'s Hand:`;
  displayEl.innerHTML = '';

  hand.forEach(card => {
    const el = createCardElement(card, { small: true });
    displayEl.appendChild(el);
  });

  modal.classList.remove('hidden');

  document.getElementById('spy-close-btn').onclick = () => {
    modal.classList.add('hidden');
  };
}

function showGameOver(winner, scores, isHost) {
  const modal = document.getElementById('gameover-modal');
  const nameEl = document.getElementById('winner-name');
  const tableEl = document.getElementById('score-table');
  const playAgainBtn = document.getElementById('play-again-btn');

  nameEl.textContent = `🎉 ${winner.name} 🎉`;

  let tableHTML = '<table class="scores"><tr><th>Employee</th><th>Cards Left</th><th>Penalty Points</th></tr>';
  for (const [id, data] of Object.entries(scores)) {
    const isWinner = data.cardsLeft === 0;
    tableHTML += `<tr class="${isWinner ? 'winner-row' : ''}">
      <td>${escapeHtml(data.name)}</td>
      <td>${data.cardsLeft}</td>
      <td>${isWinner ? `+${data.winnerPoints || 0} earned` : data.points}</td>
    </tr>`;
  }
  tableHTML += '</table>';
  tableEl.innerHTML = tableHTML;

  playAgainBtn.style.display = isHost ? 'inline-block' : 'none';

  modal.classList.remove('hidden');
}

function updateColorIndicator(color) {
  const el = document.getElementById('current-color-indicator');
  const colorInfo = COLOR_MAP[color] || COLOR_MAP['wild'];
  el.style.background = colorInfo.bg;
  el.title = colorInfo.label;
  el.textContent = colorInfo.label;
}

function updateDirectionIndicator(direction) {
  const el = document.getElementById('direction-indicator');
  el.textContent = direction === 1 ? '➡️' : '⬅️';
  el.className = direction === 1 ? 'direction-cw' : 'direction-ccw';
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function animateCardPlay(cardEl) {
  if (!cardEl) return;
  cardEl.classList.add('card-played-anim');
  setTimeout(() => cardEl.classList.remove('card-played-anim'), 600);
}

function playGodModeAnimation(name, callback) {
  const overlay = document.getElementById('god-mode-overlay');
  overlay.classList.remove('hidden');
  overlay.classList.add('god-mode-active');

  // Shake the entire page
  document.body.classList.add('god-mode-shake');

  // Phase 1: dramatic entrance (0-1.5s)
  // Phase 2: lenny face + text (1.5-3.5s)
  // Phase 3: fade out (3.5-5s)
  setTimeout(() => {
    overlay.querySelector('.god-mode-face').classList.add('god-face-visible');
  }, 1200);

  setTimeout(() => {
    overlay.querySelector('.god-mode-msg').classList.add('god-msg-visible');
  }, 2000);

  setTimeout(() => {
    document.body.classList.remove('god-mode-shake');
    overlay.classList.add('god-mode-fadeout');
  }, 4500);

  setTimeout(() => {
    overlay.classList.add('hidden');
    overlay.classList.remove('god-mode-active', 'god-mode-fadeout');
    overlay.querySelector('.god-mode-face').classList.remove('god-face-visible');
    overlay.querySelector('.god-mode-msg').classList.remove('god-msg-visible');
    if (callback) callback();
  }, 5500);
}
