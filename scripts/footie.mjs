#!/usr/bin/env node

const base = (process.env.FOOTIE_BASE_URL || 'https://footie.gg').replace(/\/$/, '');

async function request(path, options = {}) {
  const response = await fetch(`${base}${path}`, options);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`${response.status} ${body.error || response.statusText}`);
  }
  return body;
}

function jsonBody(value) {
  return { 'content-type': 'application/json', body: JSON.stringify(value) };
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  let result;

  if (command === 'config') {
    result = await request('/api/agent/config');
  } else if (command === 'challenge') {
    if (!args[0]) throw new Error('Usage: footie.mjs challenge <wallet>');
    result = await request('/api/agent/auth/challenge', { method: 'POST', ...jsonBody({ wallet: args[0] }) });
  } else if (command === 'verify') {
    if (!args[0] || !args[1]) throw new Error('Usage: footie.mjs verify <challengeId> <transactionHash>');
    result = await request('/api/agent/auth/verify', {
      method: 'POST',
      ...jsonBody({ challengeId: args[0], transactionHash: args[1] }),
    });
  } else if (command === 'get') {
    if (!args[0]) throw new Error('Usage: footie.mjs get <path> [accessToken]');
    const token = args[1] || process.env.FOOTIE_ACCESS_TOKEN;
    result = await request(args[0], { headers: token ? { authorization: `Bearer ${token}` } : {} });
  } else {
    throw new Error('Commands: config | challenge <wallet> | verify <challengeId> <transactionHash> | get <path> [token]');
  }

  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
