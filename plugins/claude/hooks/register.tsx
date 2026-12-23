import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Bubble } from '../types'

const NAME = 'sweelia-pet'
const WIDTH = 51
const HEIGHT = 100
const GREETING_MS = 3450
const BUBBLE_MS = 12000
const GROWN = 200 * 1024 * 1024
const HOUR = 3600000

const isOut = atom({ plugin: 'sweelia', key: 'isOut' } as const, false)
const greeting = atom({ plugin: 'sweelia', key: 'greeting' } as const, 0)
const isGreeting = atom({ plugin: 'sweelia', key: 'isGreeting' } as const, false)
const bubble = atom({ plugin: 'sweelia', key: 'bubble' } as const, null as Bubble)

// The build and temp totals of the preview tool, in bytes. Files to check are left out.
export function leftovers(report: string): number {
  const unit: Record<string, number> = { KB: 1024, MB: 1048576, GB: 1073741824 }
  let bytes = 0
  for (const line of report.split('\n')) {
    const found = /^(?:Build and test leftovers|Old agent files)[^:]*: ([\d.]+) (KB|MB|GB) in /.exec(line)
    if (found) bytes += Number(found[1]) * (unit[found[2] ?? ''] ?? 0)
  }

  return bytes
}

const art = new Map<string, string>()
let before: number | null = null
let hasTold = false
let looked = 0

// Read-only: the same preview the plugin's own tool gives.
async function look($: EngineInterface, cwd: string): Promise<number | null> {
  const ask = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'sweelia_preview', arguments: { workspace: cwd } } }
  try {
    const { stdout } = await $.process.run(['node', `${$.plugin.root}/bridge.mjs`, 'claude'], {
      stdin: JSON.stringify(ask) + '\n',
      timeoutMs: 15000,
    })
    const answer = JSON.parse(stdout) as { result?: { isError?: boolean; content?: { text?: string }[] } }

    return answer.result?.isError ? null : leftovers(answer.result?.content?.[0]?.text ?? '')
  } catch {
    return null
  }
}

async function say($: EngineInterface, text: string) {
  const until = (await $.clock.now()) + BUBBLE_MS
  await update($, bubble, () => ({ text, until }))
  $.clock.after(BUBBLE_MS, () => void update($, bubble, now => (now?.until === until ? null : now)))
}

async function greet($: EngineInterface) {
  if (await read($, isGreeting)) return
  await update($, greeting, n => n + 1)
  await update($, isGreeting, () => true)
  $.clock.after(GREETING_MS, () => void update($, isGreeting, () => false))
}

// The desktop app brings its own companion, so this one stays in unless she is asked for.
async function isWanted($: EngineInterface): Promise<boolean> {
  const choice = await $.store.get('pet')
  if (choice === 'on' || choice === 'off') return choice === 'on'
  const local = await $.env.get('LOCALAPPDATA')
  if (!local) return true
  try {
    await $.fs.stat(`${local}/Programs/Sweelia/Sweelia.exe`)

    return false
  } catch {
    return true
  }
}

async function picture($: EngineInterface, name: 'idle' | 'wave', turn: number): Promise<string> {
  const load = async (file: string) => {
    const known = art.get(file)
    if (known) return known
    const { base64 } = await $.fs.read(`${$.plugin.root}/assets/${file}`, { as: 'bytes' })
    art.set(file, base64)

    return base64
  }

  // Browsers share one clock per picture address, so each greeting has its own and starts from the beginning.
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 102 200">` +
    `<image width="102" height="200" href="data:image/avif;turn=${turn};base64,${await load(`${name}.avif`)}"/></svg>`
  )
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    if (!e.isInteractive) return started
    await $.command.register({ name: NAME, description: 'Show or hide the Sweelia companion above the prompt' })
    if (await isWanted($)) {
      await update($, isOut, () => true)
      await greet($)
      await say($, 'Welcome back. I will keep an eye on what this session leaves behind.')
      void look($, e.cwd).then(bytes => {
        before = bytes
      })
    }

    return started
  })

  on('command.run', { command: NAME }, async $ => {
    const next = !(await read($, isOut))
    await $.store.set('pet', next ? 'on' : 'off')
    await update($, isOut, () => next)
    if (next) await greet($)

    return { text: next ? 'Sweelia is here. Move the pointer over her to say hello.' : `Sweelia is resting. Type /${NAME} to call her back.` }
  })

  on('ui.message', async ($, e, next) => {
    if (e.data === 'hello') await greet($)

    return next(e)
  })

  // One reminder in a session at most, and only when this session clearly added something.
  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (e.agentId !== undefined || hasTold || !(await read($, isOut)) || (await $.env.get('SWEELIA_NO_TIPS'))) return done
    const now = await $.clock.now()
    if (now - looked < 5 * 60000) return done
    looked = now
    const cwd = await $.session.cwd()
    void (async () => {
      const bytes = await look($, cwd)
      if (bytes === null) return
      if (before === null) before = bytes
      const grown = bytes - before
      if (grown < GROWN || hasTold) return
      hasTold = true
      // The plugin's own one-line tip may have said it a moment ago.
      const home = await $.env.get('USERPROFILE')
      try {
        const tip = JSON.parse(await $.fs.read(`${home}/.sweelia-connector.json`)) as { at?: number }
        if (now - (tip.at ?? 0) < HOUR) return
      } catch {
        // No tip so far.
      }
      await say($, `This session added about ${Math.round(grown / 1048576)} MB of build output, logs or temp files. Ask me what can be cleaned up.`)
    })()

    return done
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || !(await read($, isOut))) return next(e)
    const words = await read($, bubble)
    if (e.surface === 'desktop') {
      const { Box, Button, Client, Svg, Text } = $.ui.resolve(e)
      const waves = await read($, isGreeting)
      const source = await picture($, waves ? 'wave' : 'idle', waves ? await read($, greeting) : 0)

      return (
        <Box gap="sm" alignItems="center">
          <Box key="pet" position="relative" flexShrink={0}>
            <Svg source={source} alt={waves ? 'Sweelia waves hello' : 'Sweelia stands by'} width={WIDTH} height={HEIGHT} />
            <Box position="absolute" top={0} left={0}>
              <Client key="reach" module="./reach.tsx" props={{ columns: 7, rows: 5 }} width={7} height={5} />
            </Box>
          </Box>
          {words && (
            <Box borderStyle="round" paddingX={1} flexShrink={1}>
              <Text wrap="wrap">{words.text}</Text>
            </Box>
          )}
          <Box flexGrow={1} />
          <Button key="hide" label="Hide" onPress={() => void $.command.run({ command: NAME, args: '' })} />
        </Box>
      )
    }
    if (e.surface === 'vscode') {
      const { Box, Svg, Text } = $.ui.resolve(e)

      return (
        <Box gap="sm" alignItems="center">
          <Svg source={await picture($, 'idle', 0)} alt="Sweelia stands by" width={WIDTH} height={HEIGHT} />
          {words && <Text wrap="wrap">{words.text}</Text>}
        </Box>
      )
    }
    if (!words) return next(e)
    const { Text } = $.ui.resolve(e)

    return <Text dimColor>Sweelia: {words.text}</Text>
  })
}
