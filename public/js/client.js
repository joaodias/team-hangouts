// ============================================================
// client.js — Socket.IO client + game interaction logic
// ============================================================

const socket = io();

let myId = null;
let myName = null;
let isHost = false;
let gameState = null;
let pendingColorCard = null; // card waiting for color selection
let pendingPowerType = null; // power card waiting for target
let isTheCreator = false;

// ---- DOM elements ----
const lobbyScreen = document.getElementById('lobby-screen');
const gameScreen = document.getElementById('game-screen');
const nameInput = document.getElementById('name-input');
const joinBtn = document.getElementById('join-btn');
const startBtn = document.getElementById('start-btn');
const drawBtn = document.getElementById('draw-btn');
const unoBtn = document.getElementById('uno-btn');
const playerList = document.getElementById('player-list');
const lobbyJoined = document.getElementById('lobby-joined');
const hostControls = document.getElementById('host-controls');
const waitingMsg = document.getElementById('waiting-msg');
const playerHand = document.getElementById('player-hand');
const topCardDisplay = document.getElementById('top-card-display');
const drawPileCount = document.getElementById('draw-pile-count');
const currentTurnName = document.getElementById('current-turn-name');
const pendingDrawWarning = document.getElementById('pending-draw-warning');
const pendingDrawCount = document.getElementById('pending-draw-count');
const gameoverModal = document.getElementById('gameover-modal');
const playAgainBtn = document.getElementById('play-again-btn');

// ---- SESSION MANAGEMENT ----
const SESSION_KEY = 'payroll-uno-session';

function saveSession(token, name) {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token, name }));
  } catch (e) { /* localStorage not available */ }
}

function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}

function clearSession() {
  try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
}

// ---- AUTO-REJOIN ON PAGE LOAD ----
(function tryRejoin() {
  const session = loadSession();
  if (session && session.token) {
    socket.emit('rejoin', session.token);
  }
})();

// ---- JOIN LOBBY ----
joinBtn.addEventListener('click', joinLobby);
nameInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') joinLobby();
});

function joinLobby() {
  const name = nameInput.value.trim();
  if (!name) {
    showToast('Please enter your name, employee!', 'warning');
    return;
  }
  socket.emit('join-lobby', name);
}

// ---- SOCKET EVENTS ----

socket.on('joined', (data) => {
  myId = data.id;
  myName = data.name;
  isHost = data.isHost;
  isTheCreator = data.name === 'ProfessorKebab';

  // Save session token for reconnection
  if (data.token) {
    saveSession(data.token, data.name);
  }

  document.querySelector('.join-form').classList.add('hidden');
  lobbyJoined.classList.remove('hidden');

  if (isHost) {
    hostControls.classList.remove('hidden');
  } else {
    waitingMsg.classList.remove('hidden');
  }
});

// ---- REJOIN HANDLERS ----
socket.on('rejoined', (data) => {
  myId = data.id;
  myName = data.name;
  isHost = data.isHost;
  isTheCreator = data.name === 'ProfessorKebab';

  // Update stored token if provided
  if (data.token) {
    saveSession(data.token, data.name);
  }

  if (data.gameState === 'playing' || data.gameState === 'finished') {
    // Jump straight into the game screen
    lobbyScreen.classList.remove('active');
    gameScreen.classList.add('active');
    showToast('Welcome back! You reconnected.', 'success');
  } else {
    // Back to lobby
    document.querySelector('.join-form').classList.add('hidden');
    lobbyJoined.classList.remove('hidden');
    if (isHost) {
      hostControls.classList.remove('hidden');
    } else {
      waitingMsg.classList.remove('hidden');
    }
    showToast('Welcome back to the lobby!', 'success');
  }
});

socket.on('rejoin-failed', () => {
  // Token invalid or game gone — clear it and show normal join form
  clearSession();
});

socket.on('lobby-update', (lobby) => {
  playerList.innerHTML = '';
  lobby.players.forEach(p => {
    const li = document.createElement('li');
    li.className = 'player-item';
    li.innerHTML = `
      <span class="player-name">${escapeHtml(p.name)}</span>
      ${p.isHost ? '<span class="host-badge">👑 HOST</span>' : ''}
      ${p.id === myId ? '<span class="you-badge">(YOU)</span>' : ''}
    `;
    playerList.appendChild(li);
  });

  // Update host status if reassigned
  const me = lobby.players.find(p => p.id === myId);
  if (me && me.isHost && !isHost) {
    isHost = true;
    hostControls.classList.remove('hidden');
    waitingMsg.classList.add('hidden');
    showToast('You are now the host! 👑', 'success');
  }
});

socket.on('error-msg', (msg) => {
  showToast(msg, 'error');
});

socket.on('toast', ({ message, type }) => {
  showToast(message, type);
});

// ---- START GAME ----
startBtn.addEventListener('click', () => {
  socket.emit('start-game');
});

socket.on('game-started', () => {
  lobbyScreen.classList.remove('active');
  gameScreen.classList.add('active');
});

// ---- GAME STATE UPDATES ----
socket.on('game-state', (state) => {
  gameState = state;
  renderGame(state);
});

function renderGame(state) {
  // Render top card
  renderTopCard(state.topCard, topCardDisplay);

  // Update info bar
  drawPileCount.textContent = state.drawPileCount;
  updateColorIndicator(state.currentColor);
  updateDirectionIndicator(state.direction);

  const isMyTurn = state.currentPlayerId === myId;
  currentTurnName.textContent = isMyTurn ? '🎯 YOUR TURN!' : `${state.currentPlayerName}'s turn`;
  currentTurnName.className = isMyTurn ? 'my-turn' : '';

  // Pending draw warning
  if (state.pendingDraw > 0 && isMyTurn) {
    pendingDrawWarning.classList.remove('hidden');
    pendingDrawCount.textContent = state.pendingDraw;
  } else {
    pendingDrawWarning.classList.add('hidden');
  }

  // Render hand
  renderHand(state.hand, playerHand, onCardClick);

  // Highlight playable cards
  if (isMyTurn) {
    highlightPlayableCards(state);
    drawBtn.classList.add('draw-active');
  } else {
    drawBtn.classList.remove('draw-active');
  }

  // Render opponents
  renderOpponents(state.players, myId, state.currentPlayerId);

  // Attach challenge buttons
  document.querySelectorAll('.challenge-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const targetId = e.target.dataset.target;
      socket.emit('challenge-uno', targetId);
    });
  });

  // UNO button
  const me = state.players.find(p => p.id === myId);
  if (me && me.cardCount <= 2 && !me.calledUno && state.hand.length <= 2) {
    unoBtn.classList.remove('hidden');
  } else {
    unoBtn.classList.add('hidden');
  }

  // The secret button — only the creator sees it
  const godBtn = document.getElementById('god-mode-btn');
  if (isTheCreator && state.state === 'playing') {
    godBtn.classList.remove('hidden');
  } else {
    godBtn.classList.add('hidden');
  }
}

function highlightPlayableCards(state) {
  setTimeout(() => {
    const cards = playerHand.querySelectorAll('.card');
    cards.forEach(cardEl => {
      const cardId = cardEl.dataset.cardId;
      const card = state.hand.find(c => c.id === cardId);
      if (!card) return;

      // Check playability (simplified client-side check)
      const isPlayable = isCardPlayable(card, state);
      if (isPlayable) {
        cardEl.classList.add('card-playable');
      } else {
        cardEl.classList.add('card-dimmed');
      }
    });
  }, 50);
}

function isCardPlayable(card, state) {
  // Power cards always playable on your turn
  if (card.type === 'power') return true;
  // Wild cards always playable
  if (card.type === 'wild' || card.type === 'wild4') return true;

  // If pending draw, only draw2 stacking on draw2, or wild4
  if (state.pendingDraw > 0) {
    if (card.type === 'draw2' && state.topCard.type === 'draw2') return true;
    if (card.type === 'wild4') return true;
    return false;
  }

  // Match color
  if (card.color === state.currentColor) return true;
  // Match value
  if (card.value === state.topCard.value) return true;

  return false;
}

// ---- CARD INTERACTIONS ----
function onCardClick(card) {
  if (!gameState || gameState.currentPlayerId !== myId) {
    showToast("Hold your horses — it's not your turn!", 'warning');
    return;
  }

  if (!isCardPlayable(card, gameState)) {
    showToast("That card doesn't match! Try another.", 'warning');
    return;
  }

  // Wild or Power cards need color selection
  if (card.type === 'wild' || card.type === 'wild4') {
    pendingColorCard = card;
    showColorPicker((color) => {
      socket.emit('play-card', { cardId: card.id, chosenColor: color });
      pendingColorCard = null;
    });
    return;
  }

  if (card.type === 'power') {
    pendingColorCard = card;
    showColorPicker((color) => {
      pendingColorCard = null;
      // After color, the server will ask for power action target
      socket.emit('play-card', { cardId: card.id, chosenColor: color });
    });
    return;
  }

  // Regular card
  socket.emit('play-card', { cardId: card.id });
}

// ---- DRAW CARD ----
drawBtn.addEventListener('click', () => {
  if (!gameState || gameState.currentPlayerId !== myId) {
    showToast("It's not your turn to draw!", 'warning');
    return;
  }
  socket.emit('draw-card');
});

// ---- UNO ----
unoBtn.addEventListener('click', () => {
  socket.emit('call-uno');
});

// ---- DRAW PILE CLICK ----
document.getElementById('draw-pile').addEventListener('click', () => {
  if (!gameState || gameState.currentPlayerId !== myId) {
    showToast("It's not your turn!", 'warning');
    return;
  }
  socket.emit('draw-card');
});

// ---- POWER CARD ACTIONS ----
socket.on('power-action-needed', ({ powerType, playerId }) => {
  if (playerId !== myId) return;

  pendingPowerType = powerType;

  if (powerType === 'power-gift') {
    // First pick target, then pick card to give
    showPowerTargetPicker(gameState.players, myId, powerType, (targetId) => {
      if (!targetId) return;
      showGiftCardPicker(gameState.hand, (cardId) => {
        socket.emit('power-action', { powerType, targetId, cardId });
        pendingPowerType = null;
      });
    });
  } else {
    // Just pick target
    showPowerTargetPicker(gameState.players, myId, powerType, (targetId) => {
      if (!targetId) {
        // No valid targets, just continue
        socket.emit('power-action', { powerType, targetId: null });
      } else {
        socket.emit('power-action', { powerType, targetId });
      }
      pendingPowerType = null;
    });
  }
});

// ---- SPY REVEAL ----
socket.on('spy-reveal', ({ targetName, hand }) => {
  showSpyReveal(targetName, hand);
});

// ---- CARD PLAYED ANIMATION ----
socket.on('card-played', ({ card, playerName, playerId }) => {
  // Flash animation on discard pile
  const discardArea = document.getElementById('discard-pile');
  discardArea.classList.add('card-drop-anim');
  setTimeout(() => discardArea.classList.remove('card-drop-anim'), 500);
});

// ---- GOD MODE (secret) ----
document.getElementById('god-mode-btn').addEventListener('click', () => {
  socket.emit('god-mode');
});

socket.on('god-mode-activated', ({ name }) => {
  playGodModeAnimation(name, () => {
    // After the animation, the game-over event will handle the rest
  });
});

// ---- GAME OVER ----
socket.on('game-over', ({ winner, scores }) => {
  showGameOver(winner, scores, isHost);
});

playAgainBtn.addEventListener('click', () => {
  gameoverModal.classList.add('hidden');
  socket.emit('reset-game');
});

// ---- GAME RESET ----
socket.on('game-reset', () => {
  gameoverModal.classList.add('hidden');
  gameScreen.classList.remove('active');
  lobbyScreen.classList.add('active');

  // Reset UI
  document.querySelector('.join-form').classList.add('hidden');
  lobbyJoined.classList.remove('hidden');
  if (isHost) {
    hostControls.classList.remove('hidden');
    waitingMsg.classList.add('hidden');
  } else {
    hostControls.classList.add('hidden');
    waitingMsg.classList.remove('hidden');
  }
});
