import { Game } from './systems/game.js';
import { Sound } from './systems/sound.js';

const canvas = document.getElementById('game');
const title = document.getElementById('title-screen');
const startBtn = document.getElementById('start-btn');
const calibrating = document.getElementById('calibrating');
const fullscreenPrompt = document.getElementById('fullscreen-prompt');

let game = null;
let sound = null;

const isMobile = () => /Mobi|Android/i.test(navigator.userAgent);

if (isMobile()) {
  fullscreenPrompt.classList.remove('hidden');
}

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
  // On mobile, request fullscreen and orientation lock for better experience.
  if (isMobile()) {
    try {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
      if (screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock('landscape');
      }
    } catch (err) {
      console.warn("Could not activate fullscreen or lock orientation:", err);
    }
  }

  // Init sound on first user interaction
  sound = new Sound();
  await sound.init();

  // Transition out title
  title.classList.remove('visible');
  setTimeout(() => { title.style.display = 'none'; }, 400);

  // Create and start game
  game = new Game(canvas, calibrating, sound);
  resizeCanvas();
  await game.init(); // handles calibration upon start
  game.run();
}, { once: true }); // Use { once: true } to prevent multiple clicks

window.addEventListener('resize', resizeCanvas);

// Show title on load
window.addEventListener('DOMContentLoaded', () => {
  title.classList.add('visible');
  resizeCanvas();
});