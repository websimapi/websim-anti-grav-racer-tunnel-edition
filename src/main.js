import { Game } from './systems/game.js';

const canvas = document.getElementById('game');
const title = document.getElementById('title-screen');
const startBtn = document.getElementById('start-btn');
const calibrating = document.getElementById('calibrating');

let game = null;

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.floor(window.innerWidth * dpr);
  const h = Math.floor(window.innerHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w; canvas.height = h;
  }
  canvas.style.width = '100vw';
  canvas.style.height = '100vh';
  if (game) game.onResize(w, h, dpr);
}

startBtn.addEventListener('click', async () => {
  // Transition out title
  title.classList.remove('visible');
  setTimeout(() => { title.style.display = 'none'; }, 400);

  // Create and start game
  game = new Game(canvas, calibrating);
  resizeCanvas();
  await game.init(); // handles calibration upon start
  game.run();
});

window.addEventListener('resize', resizeCanvas);

// Show title on load
window.addEventListener('DOMContentLoaded', () => {
  title.classList.add('visible');
  resizeCanvas();
});

