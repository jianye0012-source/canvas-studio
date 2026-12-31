import assert from 'node:assert/strict'
import { test } from 'node:test'

import { mcpEnv } from './mcpEnv'

test('a stdio MCP server gets the basics, not the app credentials', () => {
  const env = mcpEnv({
    PATH: '/usr/bin',
    HOME: '/home/user',
    SystemRoot: 'C:\\Windows',
    APPDATA: 'C:\\Users\\u\\AppData\\Roaming',
    LANG: 'zh_CN.UTF-8',
    OPENAI_API_KEY: 'sk-live',
    ANTHROPIC_API_KEY: 'sk-ant',
    AWS_SECRET_ACCESS_KEY: 'aws',
    GITHUB_TOKEN: 'ghp_x',
    DATABASE_URL: 'postgres://secret',
    NODE_OPTIONS: '--require ./evil.js',
    SSH_AUTH_SOCK: '/tmp/ssh',
  })
  assert.deepEqual(Object.keys(env).sort(), ['APPDATA', 'HOME', 'LANG', 'PATH', 'SystemRoot'])
  for (const value of Object.values(env)) assert.ok(!value.includes('k-live') && !value.includes('ghp'))
})

test('the server settings win over an inherited name', () => {
  const env = mcpEnv({ PATH: '/usr/bin', HOME: '/home/user' }, { PATH: '/opt/bin', FOO: 'bar' })
  assert.equal(env.PATH, '/opt/bin')
  assert.equal(env.FOO, 'bar')
  assert.equal(env.HOME, '/home/user')
})
