const test = require('node:test');
const assert = require('node:assert');
const { _test: { youtubeIdFrom } } = require('../controllers/appVideoController');

test('YouTube links of every common shape give the video id', () => {
  const id = 'dQw4w9WgXcQ';
  for (const link of [
    `https://www.youtube.com/watch?v=${id}&t=10`,
    `https://youtu.be/${id}?si=abc`,
    `youtube.com/shorts/${id}`,
    `https://m.youtube.com/embed/${id}`,
    `https://www.youtube.com/live/${id}?feature=share`,
    id
  ]) assert.strictEqual(youtubeIdFrom(link), id, link);
});

test('links that are not YouTube videos are refused', () => {
  for (const link of ['https://example.com/watch?v=dQw4w9WgXcQ', 'hello', '', 'https://www.youtube.com/channel/abc', null]) {
    assert.strictEqual(youtubeIdFrom(link), null, String(link));
  }
});
