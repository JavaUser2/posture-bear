import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { Reminder } from '../types'

// ---- Settings ---------------------------------------------------------------
const MINUTE = 60_000
const REMIND_AFTER = 40 * MINUTE // active use before the bear shows up
const SNOOZE = 60 * MINUTE
const IDLE_AFTER = 5 * MINUTE // no input or model work for this long = idle
const TICK = MINUTE
const FRAME_MS = 450

// ---- Content ----------------------------------------------------------------
const QUIPS = [
  "Your spine called. It wants to be a straight line again, not a question mark.",
  "You're curling up like a croissant. Delicious, but not ergonomic.",
  "Shrimp posture detected. Please return to your mammal form.",
  "Fun fact: your head weighs about 5 kg. Your neck would love it back on top.",
  "Sit up! Your chair paid for lumbar support and it wants to use it.",
  "Bears hibernate hunched. You are not hibernating. Probably.",
  "Your shoulders are trying to reach your ears. They will never get there.",
  "Plot twist: the bug was your posture all along.",
  "Gravity is winning. Let's rally.",
  "Your vertebrae have filed a formal complaint with HR.",
  "You look like a gargoyle guarding the keyboard. Majestic, yet slouchy.",
  "Tall like a tree, not wilted like day-old lettuce.",
  "Your screen isn't going anywhere. You don't need to lean in to catch it.",
  "Even your code has better structure right now. Let's fix that.",
  "Chin up, buttercup. Literally: chin up.",
  "I'm not saying you're slouching, but you're aerodynamic in a way chairs aren't built for.",
  "Posture check! Pretend a string is pulling the top of your head toward the ceiling.",
  "Your future self called, from a chiropractor's waiting room.",
  "Deploying spine v2.0: now with 100% more upright.",
  "You've become one with the chair. Time to un-become.",
  "Is that a C-shaped spine? We only accept I-shaped here.",
  "Bear hug for your back: sit up and roll those shoulders.",
  "Your lungs want more room. Sit up and give them a promotion.",
  "Honey, you're hunching. (I'm a bear; everything is honey.)",
  "A wild slouch appeared! Use STRAIGHTEN UP. It's super effective!",
  "Your laptop is not a campfire. No need to huddle over it.",
  "Ears over shoulders, shoulders over hips. That's the whole spell.",
  "You're shaped like a parenthesis. Close it and sit up.",
  "Breaking news: local human discovers chairs have backs.",
  "Even Claude stands up straight. Metaphorically. We have no spine. You do.",
  "Your posture is giving 'reading the terms and conditions'. Let's reset.",
  "Neck forward, back curved, frown on. Let's flip all three.",
  "Turtle mode off. Bear mode on.",
  "You've been leaning so long the Leaning Tower of Pisa wants tips.",
  "If slouching were a sport, you'd medal. Retire undefeated: sit up.",
  "Stack your spine like a well-sorted list: neatly, one on top of the other.",
  "Shoulders back like you just won an argument with a linter.",
  "Your desk is not a pillow. Promise.",
  "Inhale, sit tall, exhale, stay tall. You're welcome.",
  "Paws off the keyboard for a sec. Your back has something to say.",
]

const TIPS = [
  "Roll your shoulders back slowly 5 times, then 5 times forward.",
  "Tuck your chin straight back (make a double chin) and hold for 10 seconds.",
  "Interlace your fingers, push your palms to the ceiling, and reach tall for 10 seconds.",
  "Tilt your right ear toward your right shoulder for 5 seconds, then switch sides.",
  "Squeeze your shoulder blades together like you're holding a pencil between them. Hold 10 seconds.",
  "Clasp your hands behind your back, open your chest and lift gently for 10 seconds.",
  "Sit tall and twist gently to the right for 5 seconds, then to the left.",
  "Stand up, put your hands on your lower back and lean back gently for 10 seconds.",
  "Extend one arm, pull back the fingers with the other hand for 5 seconds, then switch.",
  "Look away at something far off and blink slowly for 10 seconds. Your eyes need a stretch too.",
  "Shrug your shoulders up to your ears, hold 3 seconds, drop them. Repeat 3 times.",
  "Reach one arm overhead and lean to the opposite side for 5 seconds, then switch.",
]

// ---- The bear (4 rows, same width) ---------------------------------------------
const F = {
  slouch: ['           ', '  ʕ-ᴥ-ʔ    ', '  (    )\\_ ', '  ‾‾  ‾‾   '],
  snore: ['       z   ', '  ʕ-ᴥ-ʔ  z ', '  (    )\\_ ', '  ‾‾  ‾‾   '],
  alert: ['     !     ', '  ʕ°ᴥ°ʔ    ', '  (    )\\_ ', '  ‾‾  ‾‾   '],
  straight: ['           ', '  ʕ•ᴥ•ʔ    ', '  /(  )\\   ', '   ┘  └    '],
  hop: ['  ʕ•ᴥ•ʔ    ', '  \\(  )/   ', '   ┘  └    ', '           '],
  wave1: ['        ✧  ', '  ʕ•ᴥ•ʔノ  ', '  /(  )    ', '   ┘  └    '],
  wave2: ['           ', '  ʕ•ᴥ•ʔ/   ', '  /(  )    ', '   ┘  └    '],
  happy: ['           ', '  ʕ^ᴥ^ʔ    ', '  /(  )\\   ', '   ┘  └    '],
}
const SEQUENCE = [
  F.slouch, F.snore, F.slouch, F.snore,
  F.alert, F.straight, F.straight,
  F.hop, F.straight, F.hop, F.straight,
  F.wave1, F.wave2, F.wave1, F.wave2, F.wave1,
  F.happy,
]

// ---- State ------------------------------------------------------------------
const shown = atom({ plugin: 'posture-bear', key: 'shown' } as const, null, {
  shape: 'shown-1',
})
const frame = atom({ plugin: 'posture-bear', key: 'frame' } as const, 0)

// $.store keys (kept across sessions)
const K = {
  active: 'activeMs',
  snooze: 'snoozeUntil',
  quips: 'quipDeck',
  tips: 'tipDeck',
} as const

type Engine = EngineInterface

function shuffled(n: number): number[] {
  const deck = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const t = deck[i] ?? 0
    deck[i] = deck[j] ?? 0
    deck[j] = t
  }
  return deck
}

// Draw the next card of a deck; a fresh shuffle only once every card is used.
async function draw($: Engine, key: string, size: number): Promise<number> {
  const stored = await $.store.get(key)
  let deck = Array.isArray(stored)
    ? (stored as unknown[]).filter(
        (x): x is number => typeof x === 'number' && x >= 0 && x < size,
      )
    : []
  if (deck.length === 0) deck = shuffled(size)
  const card = deck[0] ?? 0
  await $.store.set(key, deck.slice(1))
  return card
}

async function num($: Engine, key: string): Promise<number> {
  const v = await $.store.get(key)
  return typeof v === 'number' ? v : 0
}

// Module variables; a reload starts them over (timers stop at a reload too).
let lastActive = 0
let lastTick = 0
let ticker: Timer | undefined
let anim: Timer | undefined

async function touch($: Engine) {
  lastActive = await $.clock.now()
}

function stopAnim() {
  anim?.cancel()
  anim = undefined
}

async function animate($: Engine) {
  stopAnim()
  await update($, frame, () => 0)
  anim = $.clock.every(FRAME_MS, () => {
    void update($, frame, f => {
      if (f + 1 >= SEQUENCE.length - 1) stopAnim()
      return Math.min(f + 1, SEQUENCE.length - 1)
    })
  })
}

const PANE = 'posture-bear'

// Apps (desktop, mobile) get a pane; the terminal gets the band above the prompt.
async function openPane($: Engine): Promise<string> {
  const surfaces = await $.session.surfaces()
  if (surfaces.length === 0) return 'no screen attached: text'
  if (!surfaces.some(one => one !== 'terminal')) return 'band only (terminal)'
  const opened = await $.ui.open({ id: PANE, title: '🐻 Posture check', placement: 'widget' })
  return opened.isPlaced ? 'pane placed' : `pane waiting: ${opened.reason}`
}

// Where no screen is attached (a cloud session seen from an app), the bear
// can't be drawn: the reminder goes into the chat as text instead.
function asText(reminder: Reminder): string {
  return [
    ...F.wave1.map(row => row.trimEnd()).filter(row => row.length > 0),
    '',
    `🐻 Posture check! ${reminder.quip}`,
    `🧘 10-second stretch: ${reminder.tip}`,
    '',
    'Type /posture-bear ok (Got it 🐻) or /posture-bear snooze (1 hour).',
  ].join('\n')
}

async function show($: Engine, fromTimer = false): Promise<string> {
  if (await read($, shown)) return openPane($)
  const quip = QUIPS[await draw($, K.quips, QUIPS.length)] ?? QUIPS[0] ?? ''
  const tip = TIPS[await draw($, K.tips, TIPS.length)] ?? TIPS[0] ?? ''
  const reminder: Reminder = { quip, tip }
  await update($, shown, () => reminder)
  await animate($)
  $.ui.toast('🐻 Posture check! Time to sit up straight.')
  const where = await openPane($)
  if (fromTimer && (await $.session.surfaces()).length === 0) {
    await $.session.append({
      message: { type: 'system', content: [{ type: 'text', text: asText(reminder) }] },
    })
  }
  return where
}

async function dismiss($: Engine, snooze: boolean) {
  stopAnim()
  await update($, shown, () => null)
  await $.ui.close({ id: PANE })
  await $.store.set(K.active, 0)
  if (snooze) await $.store.set(K.snooze, (await $.clock.now()) + SNOOZE)
  else await $.store.delete(K.snooze)
}

async function tick($: Engine) {
  const now = await $.clock.now()
  const gap = lastTick ? now - lastTick : 0
  lastTick = now
  const isActive = lastActive > 0 && now - lastActive < IDLE_AFTER
  if (!isActive || (await read($, shown))) return

  // A long gap (laptop asleep) is not use: credit one tick at most.
  const active = (await num($, K.active)) + Math.min(gap, TICK)
  await $.store.set(K.active, active)

  if (active >= REMIND_AFTER && now >= (await num($, K.snooze))) {
    await show($, true)
  }
}

export const register: Register = on => {
  // ---- Lifecycle ----
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'posture-bear',
      description: 'Posture bear: show it now; add status, ok or snooze',
    })
    {
      lastTick = await $.clock.now()
      await touch($)
      ticker?.cancel()
      ticker = $.clock.every(TICK, () => void tick($))
      // A reminder that was open before a reload keeps its bear; replay it.
      if (await read($, shown)) {
        await animate($)
        await openPane($)
      }
      // One-time preview, so the bear can be seen without waiting 40 minutes.
      else if ((await $.store.get('previewed-1')) !== true) {
        await $.store.set('previewed-1', true)
        await show($)
      }
    }
    return next(e)
  })

  // ---- Activity signals (cheap: one clock read each) ----
  on('prompt.change', async ($, e, next) => {
    await touch($)
    return next(e)
  })
  on('prompt.submit', async ($, e, next) => {
    await touch($)
    return next(e)
  })
  on('tool.call', async ($, e, next) => {
    await touch($)
    return next(e)
  })
  on('turn.complete', async ($, e, next) => {
    await touch($)
    return next(e)
  })

  // ---- /posture-bear ----
  on('command.run', { command: 'posture-bear' }, async ($, e) => {
    const arg = (e.args ?? '').trim()
    if (arg === 'status') {
      const left = Math.max(0, REMIND_AFTER - (await num($, K.active)))
      const snooze = (await num($, K.snooze)) - (await $.clock.now())
      return {
        text:
          `🐻 Next posture check in ~${Math.ceil(left / MINUTE)} min of active use.` +
          (snooze > 0 ? ` (Snoozed for another ${Math.ceil(snooze / MINUTE)} min.)` : ''),
      }
    }
    if (arg === 'ok' || arg === 'snooze') {
      const isSnooze = arg === 'snooze'
      await dismiss($, isSnooze)
      return {
        text: isSnooze
          ? '🐻 Snoozed. See you in an hour.'
          : '🐻 Nice posture! Next check in 40 minutes of active use.',
      }
    }
    const where = await show($)
    const reminder = await read($, shown)
    if ((await $.session.surfaces()).length === 0 && reminder) {
      return { text: asText(reminder) }
    }
    return {
      text: `🐻 Here comes the bear. [${where}] (Use \`/posture-bear status\` to see the timer.)`,
    }
  })

  // Closing the pane by its own close mark counts as "Got it".
  on('ui.close', async ($, e, next) => {
    if (e.id === PANE && e.origin.kind === 'person' && (await read($, shown))) {
      await dismiss($, false)
    }
    return next(e)
  })

  // ---- The pop-up: band above the prompt (terminal) ----
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const reminder = await read($, shown)
    if (!reminder || e.props.hasSurvey || e.surface !== 'terminal') return next(e)
    const art = SEQUENCE[Math.min(await read($, frame), SEQUENCE.length - 1)] ?? F.happy
    const width = e.props.bodyColumns ?? e.viewport?.columns ?? 80
    const { Box, Button, Text } = $.ui.resolve(e)

    return (
      <Box flexDirection={width < 60 ? 'column' : 'row'} borderStyle="round" borderColor="yellow" paddingX={1}>
        <Box flexDirection="column" marginRight={2} flexShrink={0}>
          {art.map(row => (
            <Text color="yellow">{row}</Text>
          ))}
        </Box>
        <Box flexDirection="column" flexGrow={1} flexShrink={1}>
          <Text bold>{reminder.quip}</Text>
          <Text>
            <Text color="cyan" bold>10-second stretch: </Text>
            {reminder.tip}
          </Text>
          <Box marginTop={1}>
            <Button key="got-it" label="Got it 🐻" hotkey="g" onPress={() => dismiss($, false)} />
            <Text> </Text>
            <Button key="snooze" label="Snooze 1h" hotkey="z" onPress={() => dismiss($, true)} />
          </Box>
        </Box>
      </Box>
    )
  })

  // ---- The pop-up: a pane (desktop and mobile apps) ----
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const reminder = await read($, shown)
    if (!reminder) return <Text dimColor>The bear is resting. 🐻</Text>
    const art = SEQUENCE[Math.min(await read($, frame), SEQUENCE.length - 1)] ?? F.happy

    return (
      <Box flexDirection="column" paddingX={1}>
        <Box flexDirection="column">
          {art.map(row => (
            <Text color="yellow">{row}</Text>
          ))}
        </Box>
        <Text bold>{reminder.quip}</Text>
        <Text>
          <Text color="cyan" bold>10-second stretch: </Text>
          {reminder.tip}
        </Text>
        <Box marginTop={1}>
          <Button key="got-it" label="Got it 🐻" hotkey="g" onPress={() => dismiss($, false)} />
          <Text> </Text>
          <Button key="snooze" label="Snooze 1h" hotkey="z" onPress={() => dismiss($, true)} />
        </Box>
      </Box>
    )
  })
}
