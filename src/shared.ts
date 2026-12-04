import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { cardSchema, type Activity, type Details } from './cards'
import project from './project.json'

const client = createClient(project.url, project.publishableKey, {
  auth: { detectSessionInUrl: false },
})
const room = z.object({
  count: z.number().int().nonnegative(),
  mine: z.uuid().nullable(),
})
const snapshotSchema = z.object({
  endsAt: z.iso.datetime({ offset: true }),
  rooms: z.object({
    board: room.optional(),
    esports: room.optional(),
    gallery: room.optional(),
  }),
  cards: z.array(cardSchema),
})
export type Snapshot = z.infer<typeof snapshotSchema>

let joining: Promise<void> | undefined
async function join() {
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
}
async function ready() {
  joining ??= (
    navigator.locks ? navigator.locks.request('favelt-join', join) : join()
  ).finally(() => {
    joining = undefined
  })
  await joining
}
export class ClosedEvent extends Error {}
function failed(message: string): never {
  if (message.includes('EVENT_CLOSED'))
    throw new ClosedEvent('종료됐거나 유효하지 않은 행사예요.')
  throw new Error('명함 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.')
}
export async function fetchRoom(event: string, activity?: Activity) {
  if (!z.uuid().safeParse(event).success)
    throw new ClosedEvent('행사 QR을 다시 확인해 주세요.')
  await ready()
  const { data, error } = await client.rpc('favelt_room', {
    p_event: event,
    p_activity: activity?.id ?? null,
  })
  if (error) failed(error.message)
  return snapshotSchema.parse(data)
}
export async function createCard(
  event: string,
  activity: Activity,
  details: Details,
  consent: boolean,
) {
  await ready()
  const { data, error } = await client.rpc('favelt_save', {
    p_event: event,
    p_activity: activity.id,
    p_details: details,
    p_consent: consent,
  })
  if (error) failed(error.message)
  return z.uuid().parse(data)
}
