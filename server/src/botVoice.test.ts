import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

// Exercise the real SDK against a local OpenAI-compatible endpoint.
const provider = createServer((req, res) => {
  let body = '';
  req.on('data', chunk => { body += chunk; });
  req.on('end', () => {
    const { model, messages } = JSON.parse(body);
    if (req.url !== '/v1/chat/completions' || req.headers.authorization !== 'Bearer test-key' || model !== 'test-model') {
      res.writeHead(400).end();
      return;
    }
    const prompt = messages[1].content;
    if (prompt.includes('Offline')) {
      res.writeHead(503).end();
      return;
    }
    const content = prompt.includes('Winner:') ? '"So close!"' : '"Catch me!"';
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
      choices: [{ message: { role: 'assistant', content } }],
    }));
  });
});
await new Promise<void>(resolve => provider.listen(0, '127.0.0.1', resolve));
after(() => provider.close());

process.env.AI_BASE_URL = `http://127.0.0.1:${(provider.address() as AddressInfo).port}/v1`;
process.env.AI_API_KEY = 'test-key';
process.env.AI_MODEL = 'test-model';
const { botLine, matchRoast } = await import('./botVoice');

test('a compatible chat endpoint supplies bot banter and results', async () => {
  assert.equal(await botLine({ name: 'Mira', event: 'grab', persona: 'sneaky' }), 'Catch me!');
  assert.equal(await matchRoast([{ name: 'You', you: true, heldS: 30 }], 'Tard'), 'So close!');
});

test('a provider outage lets the client fall back to local lines', async () => {
  assert.equal(await botLine({ name: 'Offline', event: 'grab', persona: 'cocky' }), null);
  assert.equal(await matchRoast([{ name: 'You' }], 'Offline'), null);
});
