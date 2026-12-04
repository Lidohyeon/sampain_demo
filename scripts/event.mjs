import { open, link, unlink, readFile, mkdir } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import ExcelJS from 'exceljs'
import { createClient } from '@supabase/supabase-js'

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    directory: { type: 'string' },
    event: { type: 'string', multiple: true },
    'close-now': { type: 'boolean', default: false },
  },
})
const url = process.env.SUPABASE_URL
const secret = process.env.SUPABASE_SECRET_KEY
const koreanNames = { board: '보드게임', esports: 'e스포츠', gallery: '전시회' }
const headers = [
  '활동',
  '닉네임',
  '이런 얘기 걸어주세요',
  '질문',
  '답변',
  '카테고리 1',
  '좋아하는 것 1',
  '카테고리 2',
  '좋아하는 것 2',
  '카테고리 3',
  '좋아하는 것 3',
  '인스타그램 ID',
  '만든 시간 (한국시간)',
  '조회수',
]

// SpreadsheetML uses _xHHHH_ escapes inside text cells. Encode literal
// prefixes and XML-incompatible characters once, before ExcelJS serializes them.
function excelText(value) {
  if (typeof value === 'number') return value
  return value.replace(
    /_(?=x[0-9a-fA-F]{4}_)|[\x00-\x08\x0B-\x1F\x7F\uFFFE\uFFFF]/g,
    (ch) =>
      '_x' + ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0') + '_',
  )
}

function csvCell(value) {
  if (typeof value === 'number') return String(value)
  // A quoted CSV field can still be evaluated as a formula by spreadsheet apps.
  const text = /^(?:[\t\r\n]|\s*[=+@\-＝＋＠－])/.test(value)
    ? "'" + value
    : value
  return '"' + text.replaceAll('"', '""') + '"'
}

async function writeVerifiedWorkbook(handle, tmp, rows) {
  const book = new ExcelJS.Workbook()
  const sheet = book.addWorksheet('활동 명함', {
    views: [{ state: 'frozen', ySplit: 1 }],
  })
  sheet.addRow(headers)
  for (const row of rows) sheet.addRow(row.map(excelText))
  sheet.columns.forEach((column, i) => {
    column.width = [14, 18, 42, 32, 40, 14, 28, 14, 28, 14, 28, 24, 24, 12][i]
  })
  sheet.getRow(1).font = { bold: true }
  sheet.autoFilter = { from: 'A1', to: 'N1' }
  await handle.writeFile(await book.xlsx.writeBuffer())
  await handle.sync()
  const checked = new ExcelJS.Workbook()
  await checked.xlsx.load(await readFile(tmp))
  const result = checked.worksheets[0]
  if (result.rowCount !== rows.length + 1)
    throw new Error('엑셀 행 수 검증 실패')
  for (const [n, row] of [headers, ...rows].entries()) {
    row.forEach((value, i) => {
      if ((result.getCell(n + 1, i + 1).value ?? '') !== value)
        throw new Error('엑셀 내용 검증 실패')
    })
  }
}

async function run() {
  const [action, argument] = positionals
  let event
  if (action === 'export' || action === 'csv') {
    if (action === 'csv' && values['close-now'])
      throw new Error('CSV 저장에는 --close-now를 사용할 수 없어요.')
    if (
      positionals.length > 2 ||
      (values.event?.length ?? 0) + Number(argument !== undefined) > 1
    )
      throw new Error('내보낼 행사 ID를 한 번만 지정해 주세요.')
    event =
      argument ??
      values.event?.[0] ??
      process.env.CARD_EVENT_ID ??
      process.env.FAVELT_EVENT_ID
    if (!z.uuid().safeParse(event).success)
      throw new Error(
        '내보낼 행사 ID를 확인해 주세요. --event 뒤에 행사 UUID를 입력하세요.',
      )
  } else if (
    action !== 'open' ||
    positionals.length !== 2 ||
    values.event ||
    values.directory ||
    values['close-now']
  ) {
    throw new Error(
      '행사 생성에는 종료 일시 하나를, 내보내기에는 행사 ID 하나를 지정해 주세요.',
    )
  }
  if (!url || !secret)
    throw new Error('Mac의 .env.operator 설정을 확인해 주세요.')
  const client = createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  async function rpc(name, args) {
    const { data, error } = await client.rpc(name, args)
    if (error)
      throw new Error(
        error.message === 'EVENT_STILL_OPEN'
          ? '아직 진행 중인 행사예요. 마감 후 다시 실행해 주세요.'
          : error.message,
      )
    return data
  }
  if (action === 'open') {
    const end = new Date(argument)
    if (
      !argument ||
      !Number.isFinite(end.valueOf()) ||
      !/(Z|[+-]\d\d:\d\d)$/i.test(argument)
    )
      throw new Error(
        '종료 일시와 시간대를 입력해 주세요. 예: 2026-12-05T23:59:00+09:00',
      )
    const id = await rpc('favelt_open', { p_ends_at: end.toISOString() })
    console.log(id)
    return
  }
  const directory = resolve(values.directory ?? join(homedir(), 'Downloads'))
  await mkdir(directory, { recursive: true })
  // Reserve a private local file before closing admissions. Publish the verified file atomically.
  const unique = randomUUID()
  const final = join(
    directory,
    '활동-명함-' +
      new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(
        new Date(),
      ) +
      '-' +
      unique.slice(0, 8) +
      (action === 'csv' ? '.csv' : '.xlsx'),
  )
  const tmp = join(directory, '.cards-' + unique + '.tmp')
  const handle = await open(tmp, 'wx', 0o600)
  let saved = false
  try {
    const cards =
      action === 'csv'
        ? await rpc('card_snapshot', { p_event: event })
        : await rpc('favelt_finish', {
            p_event: event,
            p_close_now: values['close-now'],
          })
    const rows = cards.map((card) => [
      koreanNames[card.activity],
      card.nickname,
      card.talk,
      card.question,
      card.answer,
      ...card.favorites.flatMap((f) => [f.category, f.text]),
      card.instagram || '',
      new Date(Date.parse(card.createdAt) + 9 * 3600_000)
        .toISOString()
        .slice(0, 19)
        .replace('T', ' '),
      z.number().int().nonnegative().parse(card.viewCount),
    ])
    if (action === 'csv') {
      const content =
        '\uFEFF' +
        [headers, ...rows]
          .map((row) => row.map(csvCell).join(',') + '\r\n')
          .join('')
      await handle.writeFile(content, 'utf8')
      await handle.sync()
      if ((await readFile(tmp, 'utf8')) !== content)
        throw new Error('CSV 내용 검증 실패')
      await link(tmp, final)
      console.log('CSV 저장 완료 (' + rows.length + '장): ' + final)
      return
    }

    await writeVerifiedWorkbook(handle, tmp, rows)
    await link(tmp, final)
    saved = true
    console.log('엑셀 저장 완료 (' + rows.length + '장): ' + final)
    await rpc('favelt_purge', { p_event: event, p_count: rows.length })
    console.log(
      '서버에서 이 행사의 원본을 삭제했습니다. 엑셀은 실험 종료 후 7일 이내 삭제해 주세요.',
    )
  } catch (error) {
    if (saved)
      console.error(
        '검증된 엑셀은 위 경로에 있습니다. 서버 정리 상태를 확인하세요.',
      )
    throw error
  } finally {
    await handle.close()
    await unlink(tmp)
  }
}
run().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
