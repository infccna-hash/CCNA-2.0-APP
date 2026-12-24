import { t, tn } from './i18n'
import { useState } from 'react'
import { allLessons, districts } from './content'
import type { Panel } from './game/types'
import { game, useGame } from './game/store'
import { Transfer } from './components/Transfer'
import { FxLayer } from './components/Fx'
import { Arcade } from './components/Arcade'
import { CableMatch } from './components/CableMatch'
import { CableRun } from './components/CableRun'
import { Drills } from './components/Drills'
import { Codex } from './components/Codex'
import { Review } from './components/Review'
import { MockExam } from './components/MockExam'
import { saveExam } from './game/exam'
import { DecisionPlayer, LabList, LabPlayer, labXp } from './components/Labs'
import { IncidentList, IncidentPlayer } from './components/Incidents'
import { DesignList, DesignPlayer } from './components/Designs'
import { designs } from './content/designs'
import { designXp, saveDraft } from './game/design'
import { isDecision, labEntries } from './content/allLabs'
import { incidents } from './content/incidents'
import { clock, incidentXp } from './game/incident'
import { sfx } from './game/sfx'
import { useEffect } from 'react'
import { BossBattle } from './components/BossBattle'
import { Story } from './components/Characters'
import { Intro } from './components/Intro'
import { LessonPlayer } from './components/LessonPlayer'
import { MapScreen } from './components/MapScreen'
import { Sandbox } from './components/Sandbox'
import { Result } from './components/Result'

type Screen =
  | { name: 'map' }
  | { name: 'transfer' }
  | { name: 'arcade' }
  | { name: 'cables' }
  | { name: 'cablerun' }
  | { name: 'drills' }
  | { name: 'codex' }
  | { name: 'review'; run: number }
  | { name: 'exam' }
  | { name: 'labs' }
  | { name: 'sandbox' }
  | { name: 'incidents' }
  | { name: 'incident'; id: string; run: number }
  | { name: 'designs' }
  | { name: 'design'; id: string; run: number }
  | { name: 'lab'; labId: string; run: number }
  | { name: 'lesson'; lessonId: string; practice: boolean; run: number }
  | { name: 'boss'; districtId: string; run: number }
  | { name: 'story'; panels: Panel[]; cta?: string; then: Screen }
  | {
      name: 'result'
      title: string
      xp: number
      accuracy: number
      streak: number
      streakBefore: number
      rankUp: boolean
      extra?: string
      hints?: number
      hintLabel?: string
      outOf?: number
      then: Screen
    }

const MAP: Screen = { name: 'map' }

// Built once, so the boss always gets the same array.
const bossPools = Object.fromEntries(
  districts.map((d) => [d.id, (d.boss?.pool === 'all' ? allLessons : d.lessons).flatMap((l) => l.challenges)]),
)

export default function App() {
  const save = useGame()
  const [screen, setScreen] = useState<Screen>(MAP)
  const [run, setRun] = useState(0) // remounts players on each new attempt

  // A soft click on every answer chip.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest?.('.chip:not(:disabled)')) sfx.play('tap')
    }
    addEventListener('pointerdown', onDown, true)
    return () => removeEventListener('pointerdown', onDown, true)
  }, [])

  let view: React.ReactNode
  if (!save.seenIntro) {
    view = <Intro onDone={(name) => game.setCallsign(name)} />
  } else if (screen.name === 'map') {
    view = (
      <MapScreen
        onPlay={(a) => {
          setRun((r) => r + 1)
          if (a.kind === 'lesson') setScreen({ name: 'lesson', lessonId: a.lessonId, practice: a.practice, run })
          else {
            const d = districts.find((x) => x.id === a.districtId)!
            setScreen({
              name: 'story',
              panels: d.boss!.intro,
              cta: t('Fight'),
              then: { name: 'boss', districtId: d.id, run },
            })
          }
        }}
        onReset={() => {
          game.reset()
          saveExam(null)
          saveDraft()
        }}
        onTransfer={() => setScreen({ name: 'transfer' })}
        onArcade={() => setScreen({ name: 'arcade' })}
        onCables={() => setScreen({ name: 'cables' })}
        onCableRun={() => setScreen({ name: 'cablerun' })}
        onDrills={() => setScreen({ name: 'drills' })}
        onCodex={() => setScreen({ name: 'codex' })}
        onReview={() => {
          setRun((r) => r + 1)
          setScreen({ name: 'review', run })
        }}
        onExam={() => setScreen({ name: 'exam' })}
        onLabs={() => setScreen({ name: 'labs' })}
        onSandbox={() => setScreen({ name: 'sandbox' })}
        onDesigns={() => setScreen({ name: 'designs' })}
      />
    )
  } else if (screen.name === 'review') {
    view = (
      <Review
        key={screen.run}
        onBack={() => setScreen(MAP)}
        onFinish={({ right, total }) => {
          const xp = Math.min(30, right * 2)
          const res = game.finish({ xp, accuracy: 0 })
          game.track('review', total)
          setScreen({
            name: 'result',
            title: t('Weak spots reviewed'),
            xp,
            accuracy: Math.round((right / total) * 100),
            streak: res.streak,
            streakBefore: res.streakBefore,
            rankUp: res.rankUp,
            extra: t('{right} of {total} remembered first try', { right, total }),
            then: MAP,
          })
        }}
      />
    )
  } else if (screen.name === 'exam') {
    view = (
      <MockExam
        onBack={() => setScreen(MAP)}
        onPractice={(lessonId) => {
          setRun((r) => r + 1)
          setScreen({ name: 'lesson', lessonId, practice: true, run })
        }}
      />
    )
  } else if (screen.name === 'codex') {
    view = <Codex onBack={() => setScreen(MAP)} />
  } else if (screen.name === 'labs') {
    view = (
      <LabList
        onBack={() => setScreen(MAP)}
        onIncidents={() => setScreen({ name: 'incidents' })}
        onOpen={(labId) => {
          setRun((r) => r + 1)
          setScreen({ name: 'lab', labId, run })
        }}
      />
    )
  } else if (screen.name === 'lab') {
    const lab = labEntries.find((l) => l.id === screen.labId)!
    const LABS: Screen = { name: 'labs' }
    const win = (hints: number) => {
      const first = !save.labs.includes(lab.id)
      const xp = labXp(first, hints)
      game.clearLab(lab.id)
      const res = game.finish({ xp, accuracy: 0 })
      game.track('labs')
      setScreen({
        name: 'result',
        title: isDecision(lab) ? t('{lab} cleared', { lab: lab.title }) : t('{lab} fixed', { lab: lab.title }),
        xp,
        accuracy: 100,
        hints,
        outOf: isDecision(lab) ? undefined : 3,
        hintLabel: isDecision(lab) ? t('WRONG CALLS') : t('HINTS'),
        streak: res.streak,
        streakBefore: res.streakBefore,
        rankUp: res.rankUp,
        extra: !first
          ? t('Replay: +5 XP')
          : isDecision(lab)
            ? hints
              ? tn(hints, 'Lab cleared with {n} wrong call', 'Lab cleared with {n} wrong calls')
              : t('Lab cleared with no wrong calls: full XP')
            : hints
              ? tn(hints, 'Lab cleared with {n} hint', 'Lab cleared with {n} hints')
              : t('Lab cleared with no hints: full XP'),
        then: LABS,
      })
    }
    view = isDecision(lab) ? (
      <DecisionPlayer key={screen.run} lab={lab} onExit={() => setScreen(LABS)} onWin={win} />
    ) : (
      <LabPlayer key={screen.run} lab={lab} onExit={() => setScreen(LABS)} onWin={win} />
    )
  } else if (screen.name === 'incidents' || screen.name === 'incident') {
    const LIST: Screen = { name: 'incidents' }
    const open = (id: string) => {
      setRun((r) => r + 1)
      setScreen({ name: 'incident', id, run: run + 1 })
    }
    const inc = screen.name === 'incident' ? incidents.find((i) => i.id === screen.id)! : null
    view =
      inc && screen.name === 'incident' ? (
        <IncidentPlayer
          key={screen.run}
          inc={inc}
          onExit={() => setScreen(LIST)}
          onRetry={() => open(inc.id)}
          onWin={(usedMs, hints) => {
            const seconds = Math.ceil(usedMs / 1000)
            const best = save.incidents[inc.id]
            const xp = incidentXp(inc, best === undefined, usedMs, hints)
            game.clearIncident(inc.id, seconds)
            const res = game.finish({ xp, accuracy: 0 })
            game.track('labs')
            setScreen({
              name: 'result',
              title: t('{title} restored', { title: inc.title }),
              xp,
              accuracy: 100,
              hints,
              streak: res.streak,
              streakBefore: res.streakBefore,
              rankUp: res.rankUp,
              extra: t(best !== undefined && seconds < best ? '{n} faults fixed in {time}, your best time yet' : '{n} faults fixed in {time}', {
                n: inc.draw,
                time: clock(seconds * 1000),
              }),
              then: LIST,
            })
          }}
        />
      ) : (
        <IncidentList onBack={() => setScreen({ name: 'labs' })} onOpen={open} />
      )
  } else if (screen.name === 'designs') {
    view = (
      <DesignList
        onBack={() => setScreen(MAP)}
        onOpen={(id) => {
          setRun((r) => r + 1)
          setScreen({ name: 'design', id, run })
        }}
      />
    )
  } else if (screen.name === 'design') {
    const m = designs.find((x) => x.id === screen.id)!
    const LIST: Screen = { name: 'designs' }
    view = (
      <DesignPlayer
        key={screen.run}
        m={m}
        onExit={() => setScreen(LIST)}
        onWin={({ stars, cost, hints }) => {
          const first = game.clearDesign(m.id, { stars, cost })
          const xp = designXp(m, first, stars, hints)
          const res = game.finish({ xp, accuracy: 0 })
          game.track('labs')
          setScreen({
            name: 'result',
            title: t('{title} holds', { title: m.title }),
            xp,
            accuracy: 100,
            hints,
            streak: res.streak,
            streakBefore: res.streakBefore,
            rankUp: res.rankUp,
            extra: `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`,
            then: LIST,
          })
        }}
      />
    )
  } else if (screen.name === 'sandbox') {
    view = <Sandbox onBack={() => setScreen(MAP)} />
  } else if (screen.name === 'arcade') {
    view = <Arcade onBack={() => setScreen(MAP)} />
  } else if (screen.name === 'cables') {
    view = <CableMatch onBack={() => setScreen(MAP)} />
  } else if (screen.name === 'cablerun') {
    view = <CableRun onBack={() => setScreen(MAP)} />
  } else if (screen.name === 'drills') {
    view = <Drills onBack={() => setScreen(MAP)} />
  } else if (screen.name === 'transfer') {
    view = <Transfer onBack={() => setScreen(MAP)} />
  } else if (screen.name === 'lesson') {
    const lesson = allLessons.find((l) => l.id === screen.lessonId)!
    view = (
      <LessonPlayer
        key={screen.run}
        lesson={lesson}
        practice={screen.practice}
        onExit={() => setScreen(MAP)}
        onFail={() =>
          setScreen({
            name: 'story',
            panels: [
              { speaker: 'null', text: t('FIREWALL BREACHED. RUN HOME, LITTLE RUNNER.') },
              { speaker: 'byte', text: t('Out of hearts. They recharge over time, or replay a cleared node as practice to repair one.') },
            ],
            cta: t('Back to map'),
            then: MAP,
          })
        }
        onComplete={(r) => {
          const xp = screen.practice ? 5 : 10 + (r.accuracy === 100 ? 5 : 0)
          const res = game.finish({ lessonId: lesson.id, xp, accuracy: r.accuracy })
          game.track(screen.practice ? 'practice' : 'missions')
          if (r.accuracy === 100) game.track('perfect')
          if (screen.practice) game.gainHeart()
          setScreen({
            name: 'result',
            title: lesson.title,
            xp,
            accuracy: r.accuracy,
            streak: res.streak,
            streakBefore: res.streakBefore,
            rankUp: res.rankUp,
            extra: screen.practice ? t('+1 heart repaired') : r.accuracy === 100 ? t('Perfect run: +5 bonus XP') : undefined,
            then: screen.practice ? MAP : { name: 'story', panels: lesson.outro, cta: t('Back to map'), then: MAP },
          })
        }}
      />
    )
  } else if (screen.name === 'boss') {
    const d = districts.find((x) => x.id === screen.districtId)!
    const boss = d.boss!
    view = (
      <BossBattle
        key={screen.run}
        boss={boss}
        pool={bossPools[d.id]}
        onExit={() => setScreen(MAP)}
        onLose={() => {
          game.loseHeart()
          setScreen({ name: 'story', panels: boss.defeat, cta: t('Back to map'), then: MAP })
        }}
        onWin={(accuracy) => {
          const first = !save.bossesDefeated.includes(d.id)
          const xp = first ? 50 : 20
          const res = game.finish({ bossId: d.id, xp, accuracy })
          game.track('bosses')
          setScreen({
            name: 'result',
            title: t('{boss} defeated', { boss: boss.name }),
            xp,
            accuracy,
            streak: res.streak,
            streakBefore: res.streakBefore,
            rankUp: res.rankUp,
            extra: d.boss?.pool === 'all' ? t('Neon Grid restored. Every district is back online.') : t('{district} restored', { district: d.name }),
            then: { name: 'story', panels: boss.victory, cta: t('Back to map'), then: MAP },
          })
        }}
      />
    )
  } else if (screen.name === 'story') {
    const s = screen
    view = (
      <div className="mx-auto min-h-full max-w-lg">
        <Story key={JSON.stringify(s.panels)} panels={s.panels} cta={s.cta} onDone={() => setScreen(s.then)} />
      </div>
    )
  } else {
    const s = screen
    view = <Result {...s} onNext={() => setScreen(s.then)} />
  }

  // Each new screen glitches in.
  const screenKey = !save.seenIntro
    ? 'intro'
    : screen.name === 'lesson'
      ? `lesson-${screen.lessonId}-${screen.run}`
      : screen.name === 'boss'
        ? `boss-${screen.run}`
        : screen.name === 'review'
          ? `review-${screen.run}`
          : screen.name === 'lab'
          ? `lab-${screen.run}`
          : screen.name === 'incident'
          ? `incident-${screen.run}`
          : screen.name === 'design'
          ? `design-${screen.run}`
          : screen.name === 'story'
          ? `story-${screen.panels[0]?.text}`
          : screen.name
  return (
    <div className="city-bg scanlines min-h-full">
      <div key={screenKey} className="anim-screen min-h-full">
        {view}
      </div>
      <FxLayer />
    </div>
  )
}
