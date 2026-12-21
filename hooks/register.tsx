import { atom, read, update } from 'claude-code'
import type { Register, EngineInterface } from 'claude-code'
import type { Info, Limit, Place } from '../types'

let timer: { cancel?: () => void } | undefined

const info = atom({ plugin: 'session-status', key: 'info' } as const, null)
const place = atom({ plugin: 'session-status', key: 'place' } as const, null)
const effort = atom({ plugin: 'session-status', key: 'effort' } as const, null)

const LABEL: Record<string, string> = { five_hour: '5h', seven_day: '7d', spend_limit: 'spend' }
const PROTECTED = ['main', 'master']

const pad = (n: number) => String(n).padStart(2, '0')

const short = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n)

const level = (percent: number) => (percent >= 90 ? 'error' : percent >= 70 ? 'warning' : 'success')

function until(iso: string): { left: string; at: string } | null {
  const at = new Date(iso)
  const ms = at.getTime() - Date.now()
  if (Number.isNaN(ms)) return null
  const min = Math.max(0, Math.round(ms / 60000))
  const d = Math.floor(min / 1440)
  const h = Math.floor((min % 1440) / 60)
  const m = min % 60
  const left = d > 0 ? `${d}d${h}h` : h > 0 ? `${h}h${pad(m)}m` : `${m}m`
  const day = d > 0 || at.getDate() !== new Date().getDate() ? `${at.getDate()}.${pad(at.getMonth() + 1)} ` : ''
  return { left, at: `${day}${pad(at.getHours())}:${pad(at.getMinutes())}` }
}

async function where($: EngineInterface): Promise<Place> {
  const cwd = await $.session.cwd()
  const none = { isWorktree: false, root: cwd, mainRoot: null, branch: null }
  try {
    const copy = await $.vcs.detect({ path: cwd })
    if (!copy) return none
    const isWorktree = copy.mainRoot !== null && copy.mainRoot !== copy.root
    return { isWorktree, root: copy.root, mainRoot: copy.mainRoot, branch: copy.branch ?? null }
  } catch {
    return none
  }
}

async function refresh($: EngineInterface): Promise<void> {
  try {
    const [here, model, usage] = await Promise.all([where($), $.session.model(), $.session.usage()])
    const limits: Limit[] = usage.rateLimits.map(l => {
      const reset = l.resetsAt ? until(l.resetsAt) : null
      return { label: LABEL[l.kind] ?? l.kind, percent: l.percentUsed, left: reset?.left ?? null, at: reset?.at ?? null }
    })
    const next: Info = {
      model,
      percent: usage.context.percent ?? null,
      tokens: usage.context.tokens ?? null,
      window: usage.context.window,
      usd: usage.cost?.usd ?? null,
      limits,
    }
    await update($, info, () => next)
    await update($, place, () => here)
  } catch {
    // keep the last drawing on a failed read
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const r = await next(e)
    // drop the status line an earlier version pinned; a reload keeps it otherwise
    $.ui.status(undefined)
    await refresh($)
    timer?.cancel?.()
    timer = $.clock.every(60_000, () => void refresh($)) as typeof timer
    return r
  })

  on('session.measure', async ($, e, next) => {
    const r = await next(e)
    await refresh($)
    return r
  })

  on('prompt.submit', async ($, e, next) => {
    void refresh($)
    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    if (e.agentId === undefined) {
      await update($, effort, () => (e.effort === undefined ? null : String(e.effort)))
    }
    return yield* next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) await refresh($)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const now = await read($, info)
    const thinking = await read($, effort)
    const below = await next(e)
    if (now === null || e.props.hasSurvey) return below

    const { Box, Text } = $.ui.resolve(e)
    const bar = <Text dimColor> │ </Text>

    return (
      <Box flexDirection="column">
        {below}
        <Box marginTop={1}>
        <Text>
          🤖 <Text color="claude">{now.model}</Text>
          {thinking !== null && (
            <Text>
              <Text dimColor> · </Text>
              <Text color="warning">⚡ {thinking}</Text>
            </Text>
          )}
          {bar}
          🧠 <Text bold>ctx</Text>{' '}
          {now.percent === null ? <Text dimColor>–%</Text> : <Text color={level(now.percent)}>{now.percent}%</Text>}
          {now.tokens !== null && (
            <Text dimColor>
              {' '}
              ({short(now.tokens)}/{short(now.window)})
            </Text>
          )}
          {now.usd !== null && (
            <Text>
              {bar}
              💰 <Text color="success">~${now.usd.toFixed(2)}</Text>
              <Text dimColor> est.</Text>
            </Text>
          )}
          {now.limits.map(l => (
            <Text>
              {bar}
              <Text bold>{l.label}</Text> <Text color={level(l.percent)}>{l.percent}%</Text>
              {l.left !== null && (
                <Text>
                  <Text color="suggestion"> ↻ {l.left}</Text>
                  <Text dimColor> ({l.at})</Text>
                </Text>
              )}
            </Text>
          ))}
        </Text>
        </Box>
      </Box>
    )
  })

  // the engine's own hint line stays; the directory line goes under it
  on('ui.render', { component: 'PromptHint' }, async ($, e, next) => {
    const here = await read($, place)
    const hint = await next(e)
    if (here === null) return hint

    const { Box, Text } = $.ui.resolve(e)
    const isProtected = here.branch !== null && PROTECTED.includes(here.branch)

    return (
      <Box flexDirection="column">
        {hint}
        <Box marginTop={1}>
        <Text>
          {here.isWorktree ? '🌿 ' : '📁 '}
          <Text bold color="success">
            {here.isWorktree ? 'worktree' : 'main'}
          </Text>{' '}
          {here.root}
          {here.branch !== null && (
            <Text bold color={isProtected ? 'error' : 'success'}>
              {' '}
              ⎇{here.branch}
            </Text>
          )}
          {isProtected && <Text dimColor> ⚠ protected: branch first</Text>}
          {here.isWorktree && <Text dimColor> (main: {here.mainRoot})</Text>}
        </Text>
        </Box>
      </Box>
    )
  })
}
