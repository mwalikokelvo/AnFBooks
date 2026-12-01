const assert = require('assert');
// Load the helpers (simulated)
global.window = {};
require('../outputs/ThingsBook/voice-controls.js');
assert(typeof window.setReadAloudRate === 'function');
assert(window.setReadAloudRate(1.5).includes('1.5'));
console.log('voice controls tests passed');
