import { expect, mock, test } from 'claude-code/testing'

test('usage sits above the prompt, the worktree line under the hint', async ($, on) => {
  mock.clock(on)
  const pinned: (string | undefined)[] = []
  on('ui.status', (_, e) => {
    pinned.push(e.text)
    return { value: undefined }
  })
  on('session.cwd', () => ({ value: '/w/task' }))
  on('session.model', () => ({ value: 'model-x' }))
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      context: { window: 1000000, tokens: 202000, percent: 20 },
      cost: { usd: 0.37 },
      rateLimits: [{ kind: 'seven_day', percentUsed: 11 }],
    },
  }))
  on('vcs.detect', () => ({ vcs: 'git', root: '/w/task', mainRoot: '/repo', branch: 'main', revision: null, defaultBranch: 'main', remote: null }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)
    return h(Box, {})
  })

  await $.session.start({ cwd: '/w/task', surface: 'terminal', isInteractive: true })
  expect(pinned).toEqual([undefined])

  const above = await $.ui.mount({ plugin: 'session-status', component: 'AbovePrompt', surface: 'terminal', props: { hasSurvey: false, isCollapsed: false } })
  expect((await above.find({ type: 'Text', text: /ctx/ }))?.text).toBe('🤖 model-x │ 🧠 ctx 20% (202k/1.0M) │ 💰 ~$0.37 est. │ 7d 11%')
  await above.unmount()

  const below = await $.ui.mount({ plugin: 'session-status', component: 'PromptHint', surface: 'terminal', props: { isDraft: false, isWorking: false, hint: '' } })
  expect((await below.find({ type: 'Text', text: /worktree/ }))?.text).toBe('🌿 worktree /w/task ⎇main ⚠ protected: branch first (main: /repo)')
  await below.unmount()
})
