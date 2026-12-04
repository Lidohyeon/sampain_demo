import {
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Dices,
  Gamepad2,
  Image as Picture,
  Layers2,
  MessageCircle,
  PencilLine,
  UsersRound,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { activities, examples, type Activity, type Card } from './cards'

const activityIcons = { board: Dices, esports: Gamepad2, gallery: Picture }
export function ActivityIcon({
  activity,
  size = 22,
}: {
  activity: Activity
  size?: number
}) {
  const Icon = activityIcons[activity.id]
  return <Icon size={size} aria-hidden="true" />
}
export function Header({
  shared = false,
  ownActivity,
}: {
  shared?: boolean
  ownActivity?: Activity['id']
}) {
  return (
    <header className="top">
      <div className="bar">
        <Link
          className="home-link"
          to={ownActivity ? '/' + ownActivity + '/room' : '/'}
        >
          <Layers2 size={20} aria-hidden="true" />
          {ownActivity ? '내 활동 방' : '활동 선택'}
        </Link>
        <span className="demo-label">
          <span />
          {shared ? '활동 명함' : '로컬 데모'}
        </span>
      </div>
    </header>
  )
}
export function Poster({ activity }: { activity: Activity }) {
  return (
    <aside
      className={'poster poster-' + activity.id}
      aria-label={activity.name + ' 대화 예시'}
    >
      <div className="poster-head">
        <span>
          <ActivityIcon activity={activity} size={18} />
          {activity.name}
        </span>
        <Layers2 size={22} aria-hidden="true" />
      </div>
      <div className="art">
        <img
          key={activity.id}
          src={'/art/' + activity.id + '.webp'}
          alt={activity.art}
        />
      </div>
      <div className="poster-foot">
        <span>
          <MessageCircle size={15} aria-hidden="true" />
          대화 예시
        </span>
        <p>{activity.subject}</p>
      </div>
    </aside>
  )
}

export function CreateLink({
  activity,
  mine,
}: {
  activity: Activity
  mine?: Pick<Card, 'id'>
}) {
  return (
    <Link
      className="btn primary"
      to={'/' + activity.id + (mine ? '/cards/' + mine.id : '/new')}
    >
      {mine ? <Layers2 size={18} /> : <PencilLine size={18} />}{' '}
      {mine ? '내 명함 보기' : '내 명함 만들기'}
      <ArrowRight className="end" size={18} />
    </Link>
  )
}
export function counts(activity: Activity, mine?: Pick<Card, 'id'>) {
  const sample = examples.filter((card) => card.activity === activity.id).length
  if (!mine && !sample) return '아직 아무도 없어요'
  return [mine && '1명 참여 중', sample > 0 && '예시 명함 ' + sample + '장']
    .filter(Boolean)
    .join(' · ')
}

export function Home({
  activity,
  select,
  owned,
  totals,
}: {
  activity: Activity
  select: (a: Activity) => void
  owned: Partial<Record<Activity['id'], Pick<Card, 'id'>>>
  totals?: Partial<Record<Activity['id'], number>>
}) {
  return (
    <main className="welcome">
      <Poster activity={activity} />
      <section className="picker">
        <h1>
          오늘 어떤 활동에 <br />
          참여하세요?
        </h1>
        <p className="subtitle">같은 활동 사람들끼리 명함을 볼 수 있어요.</p>
        <fieldset className="choices">
          <legend className="sr-only">참여할 활동</legend>
          {activities.map((a) => (
            <label className="choice" key={a.id}>
              <input
                type="radio"
                name="activity"
                checked={a.id === activity.id}
                onChange={() => select(a)}
              />
              <ActivityIcon activity={a} />
              <span className="choice-text">
                <strong>{a.name}</strong>
                <small>
                  {totals
                    ? totals[a.id]
                      ? totals[a.id] + '명 참여 중'
                      : '아직 아무도 없어요'
                    : counts(a, owned[a.id])}
                </small>
              </span>
              <span className="check">
                {a.id === activity.id && <Check size={14} />}
              </span>
            </label>
          ))}
        </fieldset>
        <div className="actions">
          <CreateLink activity={activity} mine={owned[activity.id]} />
          <Link className="btn secondary" to={'/' + activity.id + '/room'}>
            <UsersRound size={18} />
            명함 보러 가기
            <ArrowRight className="end" size={18} />
          </Link>
        </div>
      </section>
    </main>
  )
}
export function Back({ to, children }: { to: string; children: string }) {
  return (
    <Link className="back" to={to}>
      <ArrowLeft size={17} />
      {children}
    </Link>
  )
}
export function Room({
  activity,
  cards,
  shared = false,
  mine,
}: {
  activity: Activity
  shared?: boolean
  cards: Card[]
  mine?: Pick<Card, 'id'>
}) {
  return (
    <main className="page room">
      <div className="room-head">
        <div>
          <h1>{activity.name}</h1>
          <p className="subtitle">
            {shared ? cards.length + '명 참여 중' : counts(activity, mine)}
          </p>
        </div>
        <ActivityIcon activity={activity} size={36} />
      </div>
      {cards.length ? (
        <div className="grid">
          {cards.map((card) => (
            <Link
              className={'mini ' + card.color}
              to={'/' + activity.id + '/cards/' + card.id}
              key={card.id}
            >
              <div className="mini-top">
                <span>
                  {card.id === mine?.id
                    ? '내 명함'
                    : shared
                      ? '참가자 명함'
                      : '예시 명함'}
                </span>
                <ArrowDownRight size={17} />
              </div>
              <strong>{card.nickname}</strong>
              <p>{card.talk}</p>
            </Link>
          ))}
        </div>
      ) : (
        <div className="empty">
          <img src={'/art/' + activity.id + '.webp'} alt="" />
          <h2>첫 명함의 주인공이 되어주세요</h2>
          <p>이 방에 내 대화 주제를 남겨보세요.</p>
        </div>
      )}
      <p className="local-note">
        {shared
          ? '새로고침하면 새 명함이 보여요.'
          : '이 데모에서 만든 명함은 이 브라우저에서만 보여요.'}
      </p>
      <CreateLink activity={activity} mine={mine} />
    </main>
  )
}
export function Detail({
  activity,
  card,
  shared = false,
  mine,
}: {
  activity: Activity
  shared?: boolean
  card?: Card
  mine?: Pick<Card, 'id'>
}) {
  const room = '/' + activity.id + '/room'
  if (!card)
    return (
      <main className="page">
        <Back to={room}>모임 방으로</Back>
        <h1>명함을 찾을 수 없어요</h1>
      </main>
    )
  return (
    <main className="detail page">
      <Back to={room}>{activity.name + ' 모임 방'}</Back>
      <article className={'calling-card ' + card.color}>
        <div className="card-head">
          <span>
            <ActivityIcon activity={activity} size={16} />
            {activity.name}
          </span>
          <span>
            {card.id === mine?.id
              ? '내 명함'
              : shared
                ? '참가자 명함'
                : '예시 명함'}
          </span>
        </div>
        <h1>{card.nickname}</h1>
        <div className="opener">
          <small>이런 얘기 걸어주세요</small>
          <p>{card.talk}</p>
        </div>
        <div className="answer">
          <small>{card.question}</small>
          <p>{card.answer}</p>
        </div>
        <div className="likes">
          <small>좋아하는 것</small>
          <ul>
            {card.favorites.map((f, i) => (
              <li key={i}>
                <span>{f.category}</span>
                {f.text}
              </li>
            ))}
          </ul>
        </div>
        {card.instagram && <p className="card-contact">@{card.instagram}</p>}
      </article>
      <Link className="btn secondary" to={room}>
        다른 명함 보기
        <ChevronRight className="end" size={17} />
      </Link>
    </main>
  )
}
