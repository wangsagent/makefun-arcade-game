// NOVA DRIFT — entry point.
// Builds the game on the page's canvas, wires the screenshot stager, and
// starts the animation loop. Nothing here loads over the network: every
// module lives under game/src/.
import { createGame } from './game.js';
import { applyShotMode } from './shots.js';

const canvas = document.getElementById('game');
const api = createGame(canvas);
applyShotMode(api, api.game);
// Debug handle for automated play-tests (read-only state inspection).
window.__nova = api;
api.start();
