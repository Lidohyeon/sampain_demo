import {
  Component,
  type ReactNode,
  lazy,
  Suspense,
  useEffect,
  useState,
} from 'react'
import { createRoot } from 'react-dom/client'
import {
  HashRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
  useSearchParams,
} from 'react-router-dom'
import '@fontsource-variable/manrope'
import './style.css'
import {
  activities,
  examples,
  firstLocalCard,
  type Activity,
  type Card,
} from './cards'
import { Detail, Header, Home, Room } from './screens'
import { CardForm } from './CardForm'

type Owned = Partial<Record<Activity['id'], Card>>
function HomeRoute({ owned }: { owned: Owned }) {
  const [params, setParams] = useSearchParams()
  const selected =
    activities.find((a) => a.id === params.get('activity')) ?? activities[0]
  return (
    <Home
      activity={selected}
      select={(a) => setParams({ activity: a.id }, { replace: true })}
      owned={owned}
    />
  )
}
function Missing() {
  return (
    <main className="page">
      <h1>화면을 찾을 수 없어요</h1>
      <Link className="back" to="/">
        활동 선택으로
      </Link>
    </main>
  )
}
function ActivityRoute({
  screen,
  owned,
}: {
  screen: 'room' | 'new' | 'card'
  owned: Owned
}) {
  const { activityId, cardId } = useParams()
  const activity = activities.find((a) => a.id === activityId)
  if (!activity) return <Missing />
  const mine = owned[activity.id]
  const samples = examples.filter((card) => card.activity === activity.id)
  const cards = mine ? [mine, ...samples] : samples
  switch (screen) {
    case 'new':
      return mine ? (
        <Navigate replace to={'/' + activity.id + '/cards/' + mine.id} />
      ) : (
        <CardForm key={activity.id} activity={activity} />
      )
    case 'room':
      return <Room activity={activity} cards={cards} mine={mine} />
    case 'card':
      return (
        <Detail
          activity={activity}
          card={cards.find((c) => c.id === cardId)}
          mine={mine}
        />
      )
  }
}
function App() {
  const location = useLocation()
  const [, refresh] = useState(0)
  useEffect(() => {
    const update = () => refresh((n) => n + 1)
    window.addEventListener('storage', update)
    window.addEventListener('focus', update)
    return () => {
      window.removeEventListener('storage', update)
      window.removeEventListener('focus', update)
    }
  }, [])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])
  let mine: Card | undefined
  try {
    mine = firstLocalCard()
  } catch {
    /* Browsing examples remains available when browser storage is disabled. */
  }
  const owned: Owned = mine ? { [mine.activity]: mine } : {}
  if (mine && location.pathname.split('/')[1] !== mine.activity)
    return <Navigate replace to={'/' + mine.activity + '/room'} />
  return (
    <>
      <Header ownActivity={mine?.activity} />
      <Routes>
        <Route path="/" element={<HomeRoute owned={owned} />} />
        <Route
          path="/:activityId/new"
          element={<ActivityRoute screen="new" owned={owned} />}
        />
        <Route
          path="/:activityId/room"
          element={<ActivityRoute screen="room" owned={owned} />}
        />
        <Route
          path="/:activityId/cards/:cardId"
          element={<ActivityRoute screen="card" owned={owned} />}
        />
        <Route path="*" element={<Missing />} />
      </Routes>
    </>
  )
}
const SharedEvent = lazy(() => import('./SharedEvent'))
class EventLoadBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="page">
        <h1>행사 화면을 열지 못했어요</h1>
        <p role="alert">연결을 확인하고 다시 시도해 주세요.</p>
        <button
          className="btn secondary"
          onClick={() => window.location.reload()}
        >
          다시 시도
        </button>
      </main>
    )
  }
}

function Entry() {
  const { pathname } = useLocation()
  const event = new URLSearchParams(window.location.search).get('event')
  if (event === null) return <App />
  return (
    <EventLoadBoundary>
      <Suspense fallback={<main className="page">행사를 여는 중이에요.</main>}>
        <Routes>
          <Route
            path="/"
            element={<SharedEvent key={pathname} event={event} screen="home" />}
          />
          <Route
            path="/:activityId/room"
            element={<SharedEvent key={pathname} event={event} screen="room" />}
          />
          <Route
            path="/:activityId/new"
            element={<SharedEvent key={pathname} event={event} screen="new" />}
          />
          <Route
            path="/:activityId/cards/:cardId"
            element={
              <SharedEvent key={pathname} event={event} screen="detail" />
            }
          />
          <Route path="*" element={<Missing />} />
        </Routes>
      </Suspense>
    </EventLoadBoundary>
  )
}
const root = document.getElementById('root')
if (root)
  createRoot(root).render(
    <HashRouter useTransitions={false}>
      <Entry />
    </HashRouter>,
  )
