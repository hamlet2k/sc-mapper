export type K = { k: string; w?: number; label?: string } | { gap: number };
const g = (n: number): K => ({ gap: n });
const keys = (s: string) => s.split(' ').map((k) => ({ k }));

export const MAIN: K[][] = [
  [{ k: 'escape' }, g(1), ...keys('f1 f2 f3 f4'), g(0.5), ...keys('f5 f6 f7 f8'), g(0.5), ...keys('f9 f10 f11 f12')],
  [{ k: 'tilde' }, ...keys('1 2 3 4 5 6 7 8 9 0'), { k: 'minus' }, { k: 'equals' }, { k: 'backspace', w: 2 }],
  [{ k: 'tab', w: 1.5 }, ...keys('q w e r t y u i o p'), { k: 'lbracket' }, { k: 'rbracket' }, { k: 'backslash', w: 1.5 }],
  [{ k: 'capslock', w: 1.75 }, ...keys('a s d f g h j k l'), { k: 'semicolon' }, { k: 'apostrophe' }, { k: 'enter', w: 2.25 }],
  [{ k: 'lshift', w: 2.25 }, ...keys('z x c v b n m'), { k: 'comma' }, { k: 'period' }, { k: 'slash' }, { k: 'rshift', w: 2.75 }],
  [{ k: 'lctrl', w: 1.25 }, { k: 'lwin', w: 1.25, label: 'Win' }, { k: 'lalt', w: 1.25 }, { k: 'space', w: 6.25 }, { k: 'ralt', w: 1.25 }, { k: 'rwin', w: 1.25, label: 'Win' }, { k: 'apps', w: 1.25, label: 'Menu' }, { k: 'rctrl', w: 1.25 }],
];
export const NAV: K[][] = [
  keys('print scrolllock pause'),
  keys('insert home pgup'),
  keys('delete end pgdn'),
  [g(3)],
  [g(1), { k: 'up' }, g(1)],
  keys('left down right'),
];
export const NUMPAD: [string, number, number, number, number][] = [
  ['numlock', 1, 3, 1, 1], ['np_divide', 2, 3, 1, 1], ['np_multiply', 3, 3, 1, 1], ['np_subtract', 4, 3, 1, 1],
  ['np_7', 1, 4, 1, 1], ['np_8', 2, 4, 1, 1], ['np_9', 3, 4, 1, 1], ['np_add', 4, 4, 1, 2],
  ['np_4', 1, 5, 1, 1], ['np_5', 2, 5, 1, 1], ['np_6', 3, 5, 1, 1],
  ['np_1', 1, 6, 1, 1], ['np_2', 2, 6, 1, 1], ['np_3', 3, 6, 1, 1], ['np_enter', 4, 6, 1, 2],
  ['np_0', 1, 7, 2, 1], ['np_period', 3, 7, 1, 1],
];
export const MOUSE = ['mouse1', 'mouse3', 'mouse2', 'mwheel_up', 'mwheel_down', 'mouse4', 'mouse5'];
