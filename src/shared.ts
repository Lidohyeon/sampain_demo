import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { cardSchema, type Activity, type Details } from './cards'
import project from './project.json'

let client: SupabaseClient | undefined
function persistentClient() {
  try {
    const storage = window.localStorage
    const probe = 'favelt:probe:' + crypto.randomUUID()
    storage.setItem(probe, '1')
    const persisted = storage.getItem(probe) === '1'
    storage.removeItem(probe)
    if (!persisted) throw new Error()
    client ??= createClient(project.url, project.publishableKey, {
      auth: { detectSessionInUrl: false, storage },
    })
    return client
  } catch {
    throw new Error(
      '내 명함을 기억하려면 브라우저의 사이트 저장 공간을 허용한 뒤 다시 시도해 주세요.',
    )
  }
}
const room = z.object({
  count: z.number().int().nonnegative(),
  mine: z.uuid().nullable(),
})
const snapshotSchema = z.object({
  ownActivity: z.enum(['board', 'esports', 'gallery']).nullable(),
  serverNow: z.iso.datetime({ offset: true }),
  endsAt: z.iso.datetime({ offset: true }),
  rooms: z.object({
    board: room.optional(),
    esports: room.optional(),
    gallery: room.optional(),
  }),
  cards: z.array(cardSchema),
})
export type Snapshot = z.infer<typeof snapshotSchema>

let joining: Promise<SupabaseClient> | undefined
async function join() {
  const client = persistentClient()
  const { data, error } = await client.auth.getSession()
  if (error)
    throw new Error('브라우저 세션을 확인하지 못했어요. 다시 시도해 주세요.')
  if (!data.session) {
    const { error } = await client.auth.signInAnonymously()
    if (error)
      throw new Error(
        error.status === 429
          ? '이 네트워크의 시간당 입장 한도에 도달했어요. 모바일 데이터로 접속하거나 잠시 후 다시 시도해 주세요.'
          : '익명 세션을 만들지 못했어요. 네트워크 연결을 확인해 주세요.',
      )
  }
  return client
}
async function ready() {
  joining ??= (
    navigator.locks ? navigator.locks.request('favelt-join', join) : join()
  ).finally(() => {
    joining = undefined
  })
  return joining
}
export class ClosedEvent extends Error {}
function failed(message: string): never {
  if (message.includes('EVENT_CLOSED'))
    throw new ClosedEvent('종료됐거나 유효하지 않은 행사예요.')
  throw new Error('명함 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.')
}
export async function fetchRoom(
  event: string,
  activity?: Activity,
  visitCard?: string,
) {
  if (!z.uuid().safeParse(event).success)
    throw new ClosedEvent('행사 QR을 다시 확인해 주세요.')
  const client = await ready()
  const args = { p_event: event, p_activity: activity?.id ?? null }
  const { data, error } =
    visitCard && z.uuid().safeParse(visitCard).success
      ? await client.rpc('card_visit', { ...args, p_card: visitCard })
      : await client.rpc('favelt_room', args)
  if (error) failed(error.message)
  return snapshotSchema.parse(data)
}
export function membershipSignal(event: string) {
  return 'card-membership:' + event
}

function refreshMembership(event: string) {
  const signal = membershipSignal(event)
  window.dispatchEvent(new Event(signal))
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(signal)
    channel.postMessage('refresh')
    channel.close()
  }
}

export async function createCard(
  event: string,
  activity: Activity,
  details: Details,
  consent: boolean,
) {
  const client = await ready()
  const { data, error } = await client.rpc('favelt_save', {
    p_event: event,
    p_activity: activity.id,
    p_details: details,
    p_consent: consent,
  })
  if (error?.message === 'ACTIVITY_LOCKED') {
    refreshMembership(event)
    throw new Error('이미 명함을 만든 활동 방으로 이동합니다.')
  }
  if (error) failed(error.message)
  const id = z.uuid().parse(data)
  refreshMembership(event)
  return id
}
