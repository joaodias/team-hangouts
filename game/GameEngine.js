const { createDeck, shuffle, COLORS } = require('./Deck');
const Player = require('./Player');

const HAND_SIZE = 7;
const UNO_PENALTY = 2;

class GameEngine {
  constructor() {
    this.players = [];
    this.drawPile = [];
    this.discardPile = [];
    this.currentPlayerIndex = 0;
    this.direction = 1; // 1 = clockwise, -1 = counter-clockwise
    this.currentColor = null;
    this.state = 'lobby'; // lobby, playing, finished
    this.winner = null;
    this.lastAction = null;
    this.pendingDraw = 0; // stacked draw cards
    this.turnNumber = 0;
  }

  addPlayer(id, name) {
    if (this.state !== 'lobby') return { error: 'Game already in progress' };
    if (this.players.find(p => p.id === id)) return { error: 'Already in lobby' };
    if (this.players.length >= 10) return { error: 'Lobby is full (max 10)' };

    const player = new Player(id, name);
    if (this.players.length === 0) player.isHost = true;
    this.players.push(player);
    return { success: true, player };
  }

  removePlayer(id) {
    const index = this.players.findIndex(p => p.id === id);
    if (index === -1) return;

    if (this.state === 'lobby') {
      this.players.splice(index, 1);
      // Reassign host
      if (this.players.length > 0 && !this.players.some(p => p.isHost)) {
        this.players[0].isHost = true;
      }
    } else {
      // Mark as disconnected during game
      this.players[index].connected = false;
      // If it was their turn, skip
      if (index === this.currentPlayerIndex) {
        this._advanceTurn();
      }
    }
  }

  startGame() {
    if (this.players.length < 2) return { error: 'Need at least 2 players' };
    if (this.state !== 'lobby') return { error: 'Game already started' };

    this.state = 'playing';
    this.drawPile = shuffle(createDeck());

    // Deal cards
    for (const player of this.players) {
      const cards = this.drawPile.splice(0, HAND_SIZE);
      player.addCards(cards);
    }

    // Flip first card (ensure it's a number card)
    let firstCard = null;
    while (!firstCard) {
      const candidate = this.drawPile.shift();
      if (candidate.type === 'number') {
        firstCard = candidate;
      } else {
        // Put non-number cards back and reshuffle
        this.drawPile.push(candidate);
        this.drawPile = shuffle(this.drawPile);
      }
    }

    this.discardPile.push(firstCard);
    this.currentColor = firstCard.color;
    this.currentPlayerIndex = 0;
    this.direction = 1;
    this.turnNumber = 1;

    return { success: true };
  }

  // Swap a player's socket ID (for reconnection)
  reconnectPlayer(oldId, newId) {
    const player = this.players.find(p => p.id === oldId);
    if (!player) return null;
    player.id = newId;
    player.connected = true;
    return player;
  }

  // Find a player by name (for reconnection lookup)
  findPlayerByName(name) {
    return this.players.find(p => p.name === name);
  }

  getCurrentPlayer() {
    return this.players[this.currentPlayerIndex];
  }

  getTopCard() {
    return this.discardPile[this.discardPile.length - 1];
  }

  // Check if a card can be played
  canPlayCard(playerId, cardId) {
    const player = this.players.find(p => p.id === playerId);
    if (!player) return { playable: false, reason: 'Player not found' };

    const card = player.getCard(cardId);
    if (!card) return { playable: false, reason: 'Card not in hand' };

    // Power cards can always be played on your turn
    if (card.type === 'power') return { playable: true };

    // Wild cards can always be played
    if (card.type === 'wild' || card.type === 'wild4') return { playable: true };

    const topCard = this.getTopCard();

    // If there are pending draws, only draw2 or wild4 can be stacked
    if (this.pendingDraw > 0) {
      if (card.type === 'draw2' && topCard.type === 'draw2') return { playable: true };
      if (card.type === 'wild4') return { playable: true };
      return { playable: false, reason: `You must draw ${this.pendingDraw} cards or stack` };
    }

    // Match by color
    if (card.color === this.currentColor) return { playable: true };

    // Match by value (number or action type)
    if (card.value === topCard.value) return { playable: true };

    return { playable: false, reason: 'Card does not match colour or value' };
  }

  // Play a card
  playCard(playerId, cardId, chosenColor = null) {
    if (this.state !== 'playing') return { error: 'Game not in progress' };

    const currentPlayer = this.getCurrentPlayer();
    if (currentPlayer.id !== playerId) return { error: 'Not your turn' };

    const { playable, reason } = this.canPlayCard(playerId, cardId);
    if (!playable) return { error: reason };

    const card = currentPlayer.removeCard(cardId);
    this.discardPile.push(card);

    const result = {
      success: true,
      card,
      player: currentPlayer.name,
      playerId: currentPlayer.id,
      effects: [],
    };

    // Handle wild color choice
    if (card.type === 'wild' || card.type === 'wild4' || card.type === 'power') {
      if (chosenColor && COLORS.includes(chosenColor)) {
        this.currentColor = chosenColor;
      } else {
        // Default to first color if none chosen (shouldn't happen with proper UI)
        this.currentColor = COLORS[0];
      }
      result.newColor = this.currentColor;
    } else {
      this.currentColor = card.color;
    }

    // Handle card effects
    switch (card.type) {
      case 'skip':
        this._advanceTurn();
        result.effects.push({
          type: 'skip',
          target: this.getCurrentPlayer().name,
          message: `${this.getCurrentPlayer().name} gets a Bank Holiday! Turn skipped!`,
        });
        break;

      case 'reverse':
        if (this.players.filter(p => p.connected).length === 2) {
          // With 2 players, reverse acts like skip
          this._advanceTurn();
          result.effects.push({
            type: 'skip',
            target: this.getCurrentPlayer().name,
            message: `HMRC Audit! ${this.getCurrentPlayer().name}'s turn skipped!`,
          });
        } else {
          this.direction *= -1;
          result.effects.push({
            type: 'reverse',
            message: 'HMRC Audit! Play direction reversed!',
          });
        }
        break;

      case 'draw2':
        this.pendingDraw += 2;
        result.effects.push({
          type: 'draw',
          amount: this.pendingDraw,
          message: `Emergency Tax! ${this.pendingDraw} cards stacked!`,
        });
        break;

      case 'wild4':
        this.pendingDraw += 4;
        result.effects.push({
          type: 'draw',
          amount: this.pendingDraw,
          message: `IR35 Investigation! ${this.pendingDraw} cards incoming!`,
        });
        break;

      case 'power':
        // Power cards are handled separately via handlePowerCard
        result.effects.push({
          type: 'power',
          powerType: card.value,
          message: `${card.label} played! ${card.flavorText}`,
        });
        result.needsPowerAction = card.value;
        break;
    }

    // Check for win
    if (currentPlayer.hasWon()) {
      this.state = 'finished';
      this.winner = currentPlayer;
      result.gameOver = true;
      result.winner = {
        id: currentPlayer.id,
        name: currentPlayer.name,
      };
      result.scores = this._calculateScores();
      return result;
    }

    // Check UNO - if player has 1 card and didn't call UNO
    if (currentPlayer.cardCount() === 1) {
      result.canCallUno = true;
    }

    // Advance turn (power cards that need action don't advance yet)
    if (!result.needsPowerAction) {
      this._advanceTurn();
    }

    this.turnNumber++;
    this.lastAction = result;
    return result;
  }

  // Draw a card from the pile
  drawCard(playerId) {
    if (this.state !== 'playing') return { error: 'Game not in progress' };

    const currentPlayer = this.getCurrentPlayer();
    if (currentPlayer.id !== playerId) return { error: 'Not your turn' };

    const cardsToDrawCount = this.pendingDraw > 0 ? this.pendingDraw : 1;
    const drawnCards = [];

    for (let i = 0; i < cardsToDrawCount; i++) {
      this._refillDrawPile();
      if (this.drawPile.length === 0) break;
      const card = this.drawPile.shift();
      currentPlayer.addCard(card);
      drawnCards.push(card);
    }

    this.pendingDraw = 0;

    const result = {
      success: true,
      drawnCards,
      count: drawnCards.length,
      player: currentPlayer.name,
      playerId: currentPlayer.id,
    };

    this._advanceTurn();
    this.turnNumber++;
    this.lastAction = result;
    return result;
  }

  // Call UNO
  callUno(playerId) {
    const player = this.players.find(p => p.id === playerId);
    if (!player) return { error: 'Player not found' };
    if (player.cardCount() > 2) return { error: 'Too many cards to call UNO' };

    player.callUno();
    return {
      success: true,
      player: player.name,
      message: `${player.name} calls UNO! 🚨`,
    };
  }

  // Challenge someone who didn't call UNO
  challengeUno(challengerId, targetId) {
    const target = this.players.find(p => p.id === targetId);
    if (!target) return { error: 'Target not found' };

    if (target.cardCount() !== 1) return { error: 'Target does not have exactly 1 card' };
    if (target.calledUno) return { error: 'Target already called UNO' };

    // Penalty: draw 2 cards
    const penaltyCards = [];
    for (let i = 0; i < UNO_PENALTY; i++) {
      this._refillDrawPile();
      if (this.drawPile.length === 0) break;
      const card = this.drawPile.shift();
      target.addCard(card);
      penaltyCards.push(card);
    }

    const challenger = this.players.find(p => p.id === challengerId);
    return {
      success: true,
      challenger: challenger.name,
      target: target.name,
      targetId: target.id,
      penaltyCards,
      message: `${challenger.name} caught ${target.name} not calling UNO! Draw ${UNO_PENALTY}!`,
    };
  }

  // Handle power card effects
  handlePowerCard(playerId, powerType, targetId, extraData = {}) {
    const player = this.players.find(p => p.id === playerId);
    if (!player) return { error: 'Player not found' };

    const target = this.players.find(p => p.id === targetId);
    if (powerType !== 'power-antiuno' && !target) return { error: 'Target not found' };

    let result = {};

    switch (powerType) {
      case 'power-gift': {
        // Give a card to opponent
        const cardId = extraData.cardId;
        const card = player.removeCard(cardId);
        if (!card) return { error: 'Card not in hand' };
        target.addCard(card);
        result = {
          success: true,
          type: 'gift',
          message: `${player.name} gave ${target.name} a Redundancy Package! 📦`,
          giftedCard: card,
          targetId: target.id,
        };
        break;
      }

      case 'power-spy': {
        // See opponent's hand
        result = {
          success: true,
          type: 'spy',
          message: `${player.name} is inspecting ${target.name}'s hand! 🔍`,
          revealedHand: target.getHandInfo(),
          targetId: target.id,
          targetName: target.name,
        };
        break;
      }

      case 'power-antiuno': {
        // Revoke UNO from target
        if (!target) return { error: 'Target not found' };
        if (!target.calledUno) return { error: 'Target has not called UNO' };
        target.revokeUno();
        // Penalty: draw 2
        const penaltyCards = [];
        for (let i = 0; i < UNO_PENALTY; i++) {
          this._refillDrawPile();
          if (this.drawPile.length === 0) break;
          const card = this.drawPile.shift();
          target.addCard(card);
          penaltyCards.push(card);
        }
        result = {
          success: true,
          type: 'antiuno',
          message: `Late Filing Penalty! ${target.name}'s UNO is revoked! Draw ${UNO_PENALTY}! ⏰`,
          targetId: target.id,
          penaltyCards,
        };
        break;
      }

      case 'power-steal': {
        // Steal random card from opponent
        if (target.cardCount() === 0) return { error: 'Target has no cards' };
        const randomIndex = Math.floor(Math.random() * target.hand.length);
        const stolenCard = target.hand.splice(randomIndex, 1)[0];
        player.addCard(stolenCard);
        result = {
          success: true,
          type: 'steal',
          message: `Tax Rebate! ${player.name} stole a card from ${target.name}! 🤑`,
          stolenCard,
          targetId: target.id,
        };
        break;
      }

      default:
        return { error: 'Unknown power card type' };
    }

    // Check if target won (after gift card potentially empties hand... unlikely but possible)
    if (player.hasWon()) {
      this.state = 'finished';
      this.winner = player;
      result.gameOver = true;
      result.winner = { id: player.id, name: player.name };
      result.scores = this._calculateScores();
    }

    // Advance turn after power card resolution
    this._advanceTurn();

    return result;
  }

  // Get full game state for a specific player
  getGameState(playerId) {
    const player = this.players.find(p => p.id === playerId);
    const topCard = this.getTopCard();

    return {
      state: this.state,
      currentColor: this.currentColor,
      currentPlayerIndex: this.currentPlayerIndex,
      currentPlayerId: this.getCurrentPlayer()?.id,
      currentPlayerName: this.getCurrentPlayer()?.name,
      direction: this.direction,
      topCard: topCard ? {
        id: topCard.id,
        color: topCard.color,
        value: topCard.value,
        type: topCard.type,
        label: topCard.label,
        emoji: topCard.emoji,
        flavorText: topCard.flavorText,
      } : null,
      drawPileCount: this.drawPile.length,
      pendingDraw: this.pendingDraw,
      hand: player ? player.getHandInfo() : [],
      players: this.players.map(p => p.getPublicInfo()),
      myId: playerId,
      turnNumber: this.turnNumber,
      winner: this.winner ? { id: this.winner.id, name: this.winner.name } : null,
      lastAction: this.lastAction,
    };
  }

  getLobbyState() {
    return {
      state: this.state,
      players: this.players.map(p => ({
        id: p.id,
        name: p.name,
        isHost: p.isHost,
        connected: p.connected,
      })),
    };
  }

  _advanceTurn() {
    let attempts = 0;
    do {
      this.currentPlayerIndex =
        (this.currentPlayerIndex + this.direction + this.players.length) % this.players.length;
      attempts++;
    } while (!this.players[this.currentPlayerIndex].connected && attempts < this.players.length);
  }

  _refillDrawPile() {
    if (this.drawPile.length > 0) return;
    if (this.discardPile.length <= 1) return;

    // Keep top card, shuffle the rest back
    const topCard = this.discardPile.pop();
    this.drawPile = shuffle(this.discardPile);
    this.discardPile = [topCard];
  }

  _calculateScores() {
    const scores = {};
    let totalPoints = 0;

    for (const player of this.players) {
      let points = 0;
      for (const card of player.hand) {
        if (card.type === 'number') {
          points += card.value;
        } else if (card.type === 'skip' || card.type === 'reverse' || card.type === 'draw2') {
          points += 20;
        } else if (card.type === 'wild' || card.type === 'wild4') {
          points += 50;
        } else if (card.type === 'power') {
          points += 75;
        }
      }
      scores[player.id] = {
        name: player.name,
        cardsLeft: player.cardCount(),
        points,
      };
      totalPoints += points;
    }

    if (this.winner) {
      scores[this.winner.id].winnerPoints = totalPoints;
    }

    return scores;
  }
}

module.exports = GameEngine;
