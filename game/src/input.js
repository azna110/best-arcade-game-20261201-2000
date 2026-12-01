// Keyboard + mouse input for Lumen Harvest. The game reads this once per fixed
// step; edge-triggered keys are consumed so a single press fires exactly once.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: canvas.width / 2, y: canvas.height / 2, down: false, right: false };
    this.anyKey = false;
    this._attach();
  }

  _attach() {
    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
        event.preventDefault();
      }
      if (!event.repeat) {
        this.pressed.add(event.code);
        this.anyKey = true;
      }
      this.keys.add(event.code);
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.down = false;
      this.mouse.right = false;
    });
    this.canvas.addEventListener('mousemove', (event) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.x = ((event.clientX - rect.left) / rect.width) * this.canvas.width;
      this.mouse.y = ((event.clientY - rect.top) / rect.height) * this.canvas.height;
    });
    this.canvas.addEventListener('mousedown', (event) => {
      if (event.button === 0) this.mouse.down = true;
      if (event.button === 2) this.mouse.right = true;
      this.anyKey = true;
      event.preventDefault();
    });
    window.addEventListener('mouseup', (event) => {
      if (event.button === 0) this.mouse.down = false;
      if (event.button === 2) this.mouse.right = false;
    });
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  down(code) {
    return this.keys.has(code);
  }

  // True once, on the step right after the key went down.
  hit(code) {
    return this.pressed.has(code);
  }

  endStep() {
    this.pressed.clear();
    this.anyKey = false;
  }

  // Normalised movement vector from WASD or the arrow keys.
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.down('KeyA') || this.down('ArrowLeft')) x -= 1;
    if (this.down('KeyD') || this.down('ArrowRight')) x += 1;
    if (this.down('KeyW') || this.down('ArrowUp')) y -= 1;
    if (this.down('KeyS') || this.down('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.sqrt(2);
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  firing() {
    return this.mouse.down || this.down('Space');
  }

  novaPressed() {
    return this.hit('KeyE') || this.mouse.right;
  }
}
