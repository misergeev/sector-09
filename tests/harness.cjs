'use strict';

const assert = require('assert').strict;
const vm = require('vm');
const gameScripts = [new vm.Script(require('./source.cjs'))];

const noop = () => {};
const gradient = () => ({ addColorStop: noop });
const drawing = new Proxy({ createRadialGradient: gradient, createLinearGradient: gradient }, {
  get: (context, property) => context[property] ?? noop
});

function createElement() {
  const children = [];
  const listeners = new Map();
  return {
    width: 1440,
    height: 810,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1440, height: 810 }),
    getContext: () => drawing,
    children,
    get firstElementChild() { return children[0]; },
    addEventListener: (type, listener) => listeners.set(type, listener),
    click: () => listeners.get('click')?.(),
    append: (...nodes) => children.push(...nodes),
    replaceChildren: () => { children.length = 0; },
    focus: noop,
    setAttribute: noop,
    classList: { add: noop, remove: noop, toggle: noop }
  };
}

module.exports = function game() {
  let nextFrame;
  const saves = new Map();
  const context = vm.createContext({
    document: { querySelector: createElement, createElement, addEventListener: noop },
    window: { addEventListener: noop },
    localStorage: { getItem: (key) => saves.get(key) ?? null, setItem: (key, value) => saves.set(key, String(value)) },
    performance: { now: () => 0 },
    requestAnimationFrame: (callback) => { nextFrame = callback; }
  });
  for (const script of gameScripts) script.runInContext(context);
  return code => vm.runInContext(code, context);
};
