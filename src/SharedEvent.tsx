import { useEffect, useState } from 'react'
import {
  Navigate,
  useLocation,
  useParams,
  useSearchParams,
} from 'react-router-dom'
import { activities } from './cards'
import { Header, Home, Room, Detail } from './screens'
import { CardForm } from './CardForm'
import {
  ClosedEvent,
  createCard,
  fetchRoom,
  membershipSignal,
  type Snapshot,
} from './shared'

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; data: Snapshot }
  | { kind: 'error'; message: string; closed: boolean }
export default function SharedEvent({
  event,
  screen,
}: {
  event: string
  screen: 'home' | 'room' | 'new' | 'detail'
}) {
  const { activityId, cardId } = useParams()
  const [params, setParams] = useSearchParams()
  const selected =
    activities.find((a) => a.id === params.get('activity')) ?? activities[0]
  const activity = activities.find((a) => a.id === activityId)
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [attempt, retry] = useState(0)
  const { pathname } = useLocation()
  useEffect(() => {
    let active = true,
      request = 0
    let expiry: ReturnType<typeof setTimeout>
    const update = async () => {
      const seq = ++request
      try {
        const data = await fetchRoom(event, activity)
        if (!active || seq !== request) return
        clearTimeout(expiry)
        const close = () =>
          setState({ kind: 'error', closed: true, message: '종료된 행사예요.' })
        const remaining = Date.parse(data.endsAt) - Date.parse(data.serverNow)
        if (remaining <= 0) return close()
        expiry = setTimeout(
          remaining > 2_147_000_000 ? update : close,
          Math.min(remaining, 2_147_000_000),
        )
        setState({ kind: 'ready', data })
      } catch (e) {
        if (active && seq === request)
          setState({
            kind: 'error',
            closed: e instanceof ClosedEvent,
            message: e instanceof Error ? e.message : '다시 시도해 주세요.',
          })
      }
    }
    void update()
    const signal = membershipSignal(event)
    const channel =
      typeof BroadcastChannel === 'undefined'
        ? undefined
        : new BroadcastChannel(signal)
    channel?.addEventListener('message', update)
    window.addEventListener(signal, update)
    window.addEventListener('focus', update)
    window.addEventListener('pageshow', update)
    return () => {
      active = false
      clearTimeout(expiry)
      channel?.close()
      window.removeEventListener(signal, update)
      window.removeEventListener('focus', update)
      window.removeEventListener('pageshow', update)
    }
  }, [event, activity, pathname, screen, attempt])
  let content
  if (state.kind === 'loading')
    content = (
      <main className="page" role="status">
        명함을 불러오는 중이에요.
      </main>
    )
  else if (state.kind === 'error')
    content = (
      <main className="page">
        <h1>{state.closed ? '행사 안내' : '연결을 확인해 주세요'}</h1>
        <p role="alert">{state.message}</p>
        {!state.closed && (
          <button className="btn secondary" onClick={() => retry((n) => n + 1)}>
            다시 시도
          </button>
        )}
      </main>
    )
  else {
    const { rooms, cards, endsAt } = state.data
    const totals: Partial<Record<(typeof activities)[number]['id'], number>> =
      {}
    const owned: Partial<
      Record<(typeof activities)[number]['id'], { id: string }>
    > = {}
    for (const a of activities) {
      const info = rooms[a.id]
      totals[a.id] = info?.count ?? 0
      if (info?.mine) owned[a.id] = { id: info.mine }
    }
    const mine = activity && owned[activity.id]
    if (state.data.ownActivity && state.data.ownActivity !== activity?.id)
      content = <Navigate replace to={'/' + state.data.ownActivity + '/room'} />
    else if (screen === 'home')
      content = (
        <Home
          activity={selected}
          owned={owned}
          totals={totals}
          select={(a) => setParams({ activity: a.id }, { replace: true })}
        />
      )
    else if (!activity) content = <Navigate to="/" replace />
    else if (screen === 'new')
      content = mine ? (
        <Navigate replace to={'/' + activity.id + '/cards/' + mine.id} />
      ) : (
        <CardForm
          activity={activity}
          endsAt={endsAt}
          save={(details, consent) =>
            createCard(event, activity, details, consent)
          }
        />
      )
    else if (screen === 'room')
      content = <Room activity={activity} cards={cards} mine={mine} shared />
    else
      content = (
        <Detail
          activity={activity}
          card={cards.find((c) => c.id === cardId)}
          mine={mine}
          shared
        />
      )
  }
  return (
    <>
      <Header
        shared
        ownActivity={
          state.kind === 'ready'
            ? (state.data.ownActivity ?? undefined)
            : undefined
        }
      />
      {content}
    </>
  )
}
