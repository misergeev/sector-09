import { state } from '../state.js';
import { portraitView } from '../dom.js';

function movementDirection() {
  const { x, y } = state.input.moveStick.contact ? state.input.moveStick : {
    x: Number(state.input.keys.has('KeyD') || state.input.keys.has('ArrowRight')) - Number(state.input.keys.has('KeyA') || state.input.keys.has('ArrowLeft')),
    y: Number(state.input.keys.has('KeyS') || state.input.keys.has('ArrowDown')) - Number(state.input.keys.has('KeyW') || state.input.keys.has('ArrowUp'))
  };
  return portraitView?.matches ? { x: y, y: -x } : { x, y };
}

export { movementDirection };
