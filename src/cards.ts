import { z } from 'zod'

export const activities = [
  {
    id: 'board',
    name: '보드게임',
    subject: '처음 만난 사람과 하기 좋은 게임, 뭐가 있을까요?',
    art: '주사위와 알록달록한 말이 놓인 보드판',
  },
  {
    id: 'esports',
    name: 'e스포츠',
    subject: '같이 플레이할 때 가장 재밌는 게임은요?',
    art: '버튼이 알록달록한 게임 컨트롤러',
  },
  {
    id: 'gallery',
    name: '전시회',
    subject: '오래 기억에 남은 전시가 있나요?',
    art: '두 점의 그림과 푸른 조각이 놓인 전시장',
  },
] as const
export type Activity = (typeof activities)[number]
export const questions = [
  '요즘 푹 빠진 것',
  '나랑 친해지는 방법',
  '자신 있게 추천할 수 있는 것',
  '주말엔 주로 이걸 해요',
] as const
export const categories = [
  '음악',
  '영화',
  '책',
  '여행',
  '음식',
  '운동',
  '게임',
  '덕질',
] as const
export const colors = ['mint', 'peach', 'sky', 'butter', 'lilac'] as const
const words = (max: number) => z.string().trim().min(1).max(max)
const favorite = z.object({ category: z.enum(categories), text: words(24) })
export const detailsSchema = z.object({
  nickname: words(12),
  talk: words(56),
  question: z.enum(questions),
  answer: words(48),
  favorites: z.tuple([favorite, favorite, favorite]),
  instagram: z
    .string()
    .trim()
    .max(30)
    .regex(/^[A-Za-z0-9._]*$/),
})
export const cardSchema = detailsSchema.extend({
  id: z.string(),
  activity: z.enum(['board', 'esports', 'gallery']),
  color: z.enum(colors),
  createdAt: z.string().datetime({ offset: true }),
})
export type Details = z.infer<typeof detailsSchema>
export type Card = z.infer<typeof cardSchema>

function example(
  id: string,
  activity: Activity['id'],
  color: Card['color'],
  nickname: string,
  talk: string,
  question: Card['question'],
  answer: string,
  favorites: Card['favorites'],
): Card {
  return {
    id,
    activity,
    color,
    nickname,
    talk,
    question,
    answer,
    favorites,
    instagram: '',
    createdAt: '2026-12-05T00:00:00Z',
  }
}

export const examples = [
  example(
    'yurim',
    'board',
    'butter',
    '유림',
    '요즘 하는 보드게임 추천해 주세요',
    questions[0],
    '동네 빵집에서 소금빵 하나씩 먹어보기',
    [
      { category: '음식', text: '겉이 바삭한 소금빵' },
      { category: '여행', text: '혼자 떠나는 기차 여행' },
      { category: '게임', text: '티켓 투 라이드' },
    ],
  ),
  example(
    'dohyeon',
    'board',
    'mint',
    '도현',
    '스플렌더 고수 찾아요',
    questions[2],
    '성수에서 먹은 수제버거',
    [
      { category: '게임', text: '스플렌더 한 판' },
      { category: '음악', text: '힙합 플레이리스트' },
      { category: '운동', text: '주말 풋살' },
    ],
  ),
  example(
    'haneul',
    'board',
    'lilac',
    '하늘',
    '고양이 사진 자랑해도 돼요?',
    questions[1],
    '고양이 사진 한 장이면 충분해요',
    [
      { category: '책', text: '여행 에세이' },
      { category: '영화', text: '리틀 포레스트' },
      { category: '덕질', text: '길고양이 관찰' },
    ],
  ),
  example(
    'minji',
    'esports',
    'peach',
    '민지',
    '응원하는 팀이 어디예요?',
    questions[3],
    '친구들과 경기 같이 보기',
    [
      { category: '게임', text: '협동 게임' },
      { category: '음식', text: '경기 볼 때는 치킨' },
      { category: '운동', text: '저녁 산책' },
    ],
  ),
  example(
    'junho',
    'esports',
    'sky',
    '준호',
    '다음에 같이 듀오 해요',
    questions[0],
    '새로운 챔피언 연습하기',
    [
      { category: '게임', text: '미드 플레이' },
      { category: '음악', text: '게임 사운드트랙' },
      { category: '영화', text: '스포츠 다큐' },
    ],
  ),
]

const key = (activity: Activity) => 'favelt:demo:v1:' + activity.id
const day = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export function readMine(activity: Activity): Card | undefined {
  const raw = localStorage.getItem(key(activity))
  if (!raw) return
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    value = null
  }
  const card = cardSchema.safeParse(value)
  if (
    card.success &&
    card.data.activity === activity.id &&
    day.format(new Date(card.data.createdAt)) === day.format(new Date())
  )
    return card.data
  localStorage.removeItem(key(activity))
}

export function firstLocalCard() {
  return activities
    .map(readMine)
    .filter((card) => card !== undefined)
    .sort(
      (a, b) =>
        Date.parse(a.createdAt) - Date.parse(b.createdAt) ||
        a.id.localeCompare(b.id),
    )[0]
}

export async function saveMine(
  activity: Activity,
  details: Details,
): Promise<Card> {
  function save() {
    const existing = firstLocalCard()
    if (existing) return existing
    const card = cardSchema.parse({
      ...details,
      activity: activity.id,
      id: crypto.randomUUID(),
      color: colors[Math.floor(Math.random() * colors.length)],
      createdAt: new Date().toISOString(),
    })
    localStorage.setItem(key(activity), JSON.stringify(card))
    return card
  }
  return navigator.locks
    ? navigator.locks.request('card-demo-save', save)
    : save()
}
