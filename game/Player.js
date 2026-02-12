class Player {
  constructor(id, name) {
    this.id = id;
    this.name = name;
    this.hand = [];
    this.calledUno = false;
    this.isHost = false;
    this.connected = true;
  }

  addCard(card) {
    this.hand.push(card);
    this.calledUno = false;
  }

  addCards(cards) {
    this.hand.push(...cards);
    this.calledUno = false;
  }

  removeCard(cardId) {
    const index = this.hand.findIndex(c => c.id === cardId);
    if (index === -1) return null;
    return this.hand.splice(index, 1)[0];
  }

  hasCard(cardId) {
    return this.hand.some(c => c.id === cardId);
  }

  getCard(cardId) {
    return this.hand.find(c => c.id === cardId);
  }

  cardCount() {
    return this.hand.length;
  }

  callUno() {
    this.calledUno = true;
  }

  revokeUno() {
    this.calledUno = false;
  }

  hasWon() {
    return this.hand.length === 0;
  }

  // Get hand info visible to this player (full detail)
  getHandInfo() {
    return this.hand.map(card => ({
      id: card.id,
      color: card.color,
      value: card.value,
      type: card.type,
      label: card.label,
      emoji: card.emoji,
      flavorText: card.flavorText,
    }));
  }

  // Get info visible to other players (card count only)
  getPublicInfo() {
    return {
      id: this.id,
      name: this.name,
      cardCount: this.hand.length,
      calledUno: this.calledUno,
      connected: this.connected,
    };
  }
}

module.exports = Player;
