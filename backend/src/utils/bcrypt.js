// Native bcrypt runs in the libuv thread pool (does not block the server); falls back to the pure-JS bcryptjs.
let impl;
try { impl = require('bcrypt'); } catch (e) { impl = require('bcryptjs'); }
module.exports = impl;
