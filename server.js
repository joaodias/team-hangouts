const express = require('express');
const http = require('http');
const crypto = require('crypto');
const { Server } = require('socket.io');
const path = require('path');
const GameEngine = require('./game/GameEngine');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));

// Game instance
let game = new GameEngine();

// Session tokens: token -> { name, oldSocketId }
const sessionTokens = new Map();

// Helper: broadcast lobby state to all
function broadcastLobby() {
  io.emit('lobby-update', game.getLobbyState());
}

// Helper: broadcast game state to each player (each sees their own hand)
function broadcastGameState() {
  for (const player of game.players) {
    const socket = io.sockets.sockets.get(player.id);
    if (socket) {
      socket.emit('game-state', game.getGameState(player.id));
    }
  }
}

// Helper: send toast notification to all players
function broadcastToast(message, type = 'info') {
  io.emit('toast', { message, type });
}

// Helper: send toast to a specific player
function sendToast(playerId, message, type = 'info') {
  const socket = io.sockets.sockets.get(playerId);
  if (socket) {
    socket.emit('toast', { message, type });
  }
}

io.on('connection', (socket) => {
  console.log(`Player connected: ${socket.id}`);

  // Rejoin: player refreshed the browser and wants back in
  socket.on('rejoin', (token) => {
    if (!token || !sessionTokens.has(token)) {
      socket.emit('rejoin-failed');
      return;
    }

    const session = sessionTokens.get(token);
    const oldId = session.oldSocketId;
    const name = session.name;

    // Try to find the player in the current game by name
    const existingPlayer = game.findPlayerByName(name);
    if (!existingPlayer) {
      // Player no longer exists (game was reset, etc.)
      sessionTokens.delete(token);
      socket.emit('rejoin-failed');
      return;
    }

    // Swap the socket ID
    const player = game.reconnectPlayer(existingPlayer.id, socket.id);
    if (!player) {
      socket.emit('rejoin-failed');
      return;
    }

    // Cancel any pending disconnect removal
    if (player._disconnectTimer) {
      clearTimeout(player._disconnectTimer);
      delete player._disconnectTimer;
    }

    // Update the session mapping
    session.oldSocketId = socket.id;

    socket.emit('rejoined', {
      id: socket.id,
      name: player.name,
      isHost: player.isHost,
      token,
      gameState: game.state,
    });

    if (game.state === 'lobby') {
      broadcastLobby();
    } else {
      // Send them the current game state immediately
      socket.emit('game-state', game.getGameState(socket.id));
      broadcastGameState();
    }

    broadcastToast(`${player.name} reconnected! 🔌`, 'success');
    console.log(`${name} rejoined (${oldId} -> ${socket.id})`);
  });

  // Player joins lobby
  socket.on('join-lobby', (name) => {
    const trimmed = (name || '').trim().substring(0, 20);
    if (!trimmed) {
      socket.emit('error-msg', 'Please enter a name');
      return;
    }

    const result = game.addPlayer(socket.id, trimmed);
    if (result.error) {
      socket.emit('error-msg', result.error);
      return;
    }

    // Generate session token for reconnection
    const token = crypto.randomBytes(16).toString('hex');
    sessionTokens.set(token, { name: trimmed, oldSocketId: socket.id });

    socket.emit('joined', {
      id: socket.id,
      name: trimmed,
      isHost: result.player.isHost,
      token,
    });

    broadcastLobby();
    broadcastToast(`${trimmed} joined the lobby! 🎉`, 'success');
    console.log(`${trimmed} joined lobby`);
  });

  // Host starts game
  socket.on('start-game', () => {
    const player = game.players.find(p => p.id === socket.id);
    if (!player || !player.isHost) {
      socket.emit('error-msg', 'Only the host can start the game');
      return;
    }

    const result = game.startGame();
    if (result.error) {
      socket.emit('error-msg', result.error);
      return;
    }

    io.emit('game-started');
    broadcastGameState();
    broadcastToast('The payroll run has begun! May the best accountant win! 💷', 'success');
    console.log('Game started!');
  });

  // Player plays a card
  socket.on('play-card', ({ cardId, chosenColor }) => {
    const result = game.playCard(socket.id, cardId, chosenColor);
    if (result.error) {
      socket.emit('error-msg', result.error);
      return;
    }

    // Broadcast effects
    for (const effect of result.effects) {
      broadcastToast(effect.message, effect.type === 'power' ? 'power' : 'action');
    }

    if (result.newColor) {
      const { COLOR_DISPLAY } = require('./game/Deck');
      broadcastToast(`Colour changed to ${COLOR_DISPLAY[result.newColor]}!`, 'color');
    }

    if (result.gameOver) {
      io.emit('game-over', {
        winner: result.winner,
        scores: result.scores,
      });
      broadcastToast(`🏆 ${result.winner.name} wins! Time to file the final return! 🏆`, 'winner');
    }

    // If power card needs additional action, notify the player
    if (result.needsPowerAction) {
      socket.emit('power-action-needed', {
        powerType: result.needsPowerAction,
        playerId: socket.id,
      });
    }

    broadcastGameState();

    // Emit card played animation to all
    io.emit('card-played', {
      card: result.card,
      playerName: result.player,
      playerId: result.playerId,
    });
  });

  // Player draws a card
  socket.on('draw-card', () => {
    const result = game.drawCard(socket.id);
    if (result.error) {
      socket.emit('error-msg', result.error);
      return;
    }

    if (result.count > 1) {
      broadcastToast(`${result.player} drew ${result.count} cards! Ouch! 😬`, 'action');
    } else {
      broadcastToast(`${result.player} drew a card`, 'info');
    }

    broadcastGameState();
  });

  // Player calls UNO
  socket.on('call-uno', () => {
    const result = game.callUno(socket.id);
    if (result.error) {
      socket.emit('error-msg', result.error);
      return;
    }

    broadcastToast(result.message, 'uno');
    broadcastGameState();
  });

  // Player challenges someone's UNO
  socket.on('challenge-uno', (targetId) => {
    const result = game.challengeUno(socket.id, targetId);
    if (result.error) {
      socket.emit('error-msg', result.error);
      return;
    }

    broadcastToast(result.message, 'challenge');

    // Send the drawn cards info to the target
    sendToast(result.targetId, `You got caught! Drew ${result.penaltyCards.length} penalty cards! 😱`, 'penalty');

    broadcastGameState();
  });

  // Handle power card actions
  socket.on('power-action', ({ powerType, targetId, cardId }) => {
    const result = game.handlePowerCard(socket.id, powerType, targetId, { cardId });
    if (result.error) {
      socket.emit('error-msg', result.error);
      return;
    }

    broadcastToast(result.message, 'power');

    // Handle spy card - send revealed hand only to the spy player
    if (result.type === 'spy') {
      socket.emit('spy-reveal', {
        targetName: result.targetName,
        hand: result.revealedHand,
      });
    }

    // Handle steal - notify the victim
    if (result.type === 'steal') {
      sendToast(result.targetId, `${game.players.find(p => p.id === socket.id)?.name} stole a card from you! 😤`, 'penalty');
    }

    // Handle gift - notify the recipient
    if (result.type === 'gift') {
      sendToast(result.targetId, `You received a Redundancy Package! Check your hand! 📦`, 'penalty');
    }

    if (result.gameOver) {
      io.emit('game-over', {
        winner: result.winner,
        scores: result.scores,
      });
    }

    broadcastGameState();
  });

  // The secret power
  socket.on('god-mode', () => {
    const player = game.players.find(p => p.id === socket.id);
    if (!player || player.name !== 'ProfessorKebab') {
      socket.emit('error-msg', 'Nice try.');
      return;
    }
    if (game.state !== 'playing') {
      socket.emit('error-msg', 'Game not in progress');
      return;
    }

    // Broadcast the animation to everyone
    io.emit('god-mode-activated', { name: player.name });

    // End the game after animation plays
    setTimeout(() => {
      game.state = 'finished';
      game.winner = player;
      player.hand = []; // Ascended — no cards needed
      const scores = game._calculateScores();

      io.emit('game-over', {
        winner: { id: player.id, name: player.name },
        scores,
      });
      broadcastToast('👑 ProfessorKebab has activated GOD MODE. All hail the Kebab. 👑', 'winner');
      broadcastGameState();
    }, 5000);
  });

  // Reset game (host only)
  socket.on('reset-game', () => {
    const player = game.players.find(p => p.id === socket.id);
    if (!player || !player.isHost) {
      socket.emit('error-msg', 'Only the host can reset');
      return;
    }

    // Keep connected players, reset game
    const connectedPlayers = game.players.filter(p => p.connected);
    game = new GameEngine();

    for (const p of connectedPlayers) {
      game.addPlayer(p.id, p.name);
    }

    // Update session token mappings to point to new game's player IDs
    for (const [token, session] of sessionTokens.entries()) {
      const newPlayer = game.findPlayerByName(session.name);
      if (newPlayer) {
        session.oldSocketId = newPlayer.id;
      } else {
        sessionTokens.delete(token);
      }
    }

    io.emit('game-reset');
    broadcastLobby();
    broadcastToast('New financial year! Game reset! 📊', 'success');
    console.log('Game reset');
  });

  // Disconnect
  socket.on('disconnect', () => {
    const player = game.players.find(p => p.id === socket.id);
    if (player) {
      if (game.state === 'lobby') {
        // In lobby: remove the player but keep the token valid briefly
        // so a quick refresh can rejoin
        broadcastToast(`${player.name} disconnected 👋`, 'warning');
        // Don't remove immediately — give them 30s to reconnect
        const playerName = player.name;
        const disconnectTimer = setTimeout(() => {
          // Only remove if still disconnected (id hasn't changed)
          const current = game.players.find(p => p.name === playerName);
          if (current && current.id === socket.id) {
            game.removePlayer(socket.id);
            broadcastLobby();
          }
        }, 30000);
        player._disconnectTimer = disconnectTimer;
        player.connected = false;
        broadcastLobby();
      } else {
        // During game: just mark disconnected, preserve state for rejoin
        broadcastToast(`${player.name} disconnected 👋`, 'warning');
        game.removePlayer(socket.id);
        broadcastGameState();
      }
    }
    console.log(`Player disconnected: ${socket.id}`);
  });
});

server.listen(PORT, () => {
  console.log(`\n🏛️  UK Payroll UNO is running!`);
  console.log(`🌐 Open http://localhost:${PORT} in your browser`);
  console.log(`👥 Share the URL with your team to join!\n`);
});
