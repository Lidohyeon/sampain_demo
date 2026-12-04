import { test, expect } from '@playwright/test'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import ExcelJS from 'exceljs'

test('행사 선택과 엑셀 원문 대조 후 선택한 행사만 정리한다', async () => {
  const configured = randomUUID()
  const selected = randomUUID()
  const requests: { rpc: string | undefined; event: string }[] = []
  const talk = 'test_x0041_name_x005F_x000D_\r한글, "메모"\n다음 줄\x7F'
  const card = {
    activity: 'board',
    viewCount: 3,
    nickname: '검증',
    question: '질문',
    answer: '=1+1',
    talk,
    favorites: Array(3).fill({ category: '책', text: '단편집' }),
    createdAt: '2026-12-05T01:01:01Z',
    instagram: '',
  }
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    const rpc = req.url?.split('/').pop()
    requests.push({ rpc, event: JSON.parse(body).p_event })
    res.setHeader('Content-Type', 'application/json')
    res.end(
      JSON.stringify(
        rpc === 'favelt_finish' || rpc === 'card_snapshot' ? [card] : null,
      ),
    )
  })
  const directory = await mkdtemp(join(tmpdir(), 'favelt-operator-'))
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const address = server.address()
    if (!address || typeof address === 'string')
      throw new Error('테스트 서버 주소 없음')
    const run = (action: string, ...args: string[]) =>
      promisify(execFile)(
        process.execPath,
        ['scripts/event.mjs', action, '--directory', directory, ...args],
        {
          env: {
            ...process.env,
            CARD_EVENT_ID: configured,
            SUPABASE_SECRET_KEY: 'test-only',
            SUPABASE_URL: 'http://127.0.0.1:' + address.port,
          },
        },
      )
    for (const args of [
      [selected, configured],
      [selected, '--event', configured],
      ['--event', selected, '--event', configured],
      ['invalid'],
    ]) {
      await expect(run('export', '--close-now', ...args)).rejects.toThrow(
        /행사 ID/,
      )
    }
    expect(requests).toEqual([])
    for (const args of [[selected], ['--event', selected], []]) {
      const event = args.length ? selected : configured
      await run('export', '--close-now', ...args)
      expect(requests.splice(0)).toEqual([
        { rpc: 'favelt_finish', event },
        { rpc: 'favelt_purge', event },
      ])
    }
    const files = await readdir(directory)
    expect(files).toHaveLength(3)
    for (const file of files) {
      expect(file).toMatch(/^활동-명함-.*\.xlsx$/)
      const wb = new ExcelJS.Workbook()
      await wb.xlsx.readFile(join(directory, file))
      expect(wb.worksheets[0].getCell('C2').value).toBe(talk)
      expect(wb.worksheets[0].getCell('E2').value).toBe('=1+1')
    }
    await expect(run('csv', '--close-now')).rejects.toThrow(/--close-now/)
    expect(requests).toEqual([])
    await run('csv', selected)
    expect(requests).toEqual([{ rpc: 'card_snapshot', event: selected }])
    const csv = (await readdir(directory)).find((file) => file.endsWith('.csv'))
    if (!csv) throw new Error('CSV 파일 없음')
    const sheet = await new ExcelJS.Workbook().csv.readFile(
      join(directory, csv),
    )
    expect(sheet.rowCount).toBe(2)
    expect(sheet.getCell('N1').value).toBe('조회수')
    expect(sheet.getCell('N2').value).toBe(3)
    expect(sheet.getCell('C2').value).toBe(talk)
    expect(sheet.getCell('E2').value).toBe("'=1+1")
  } finally {
    server.close()
    await rm(directory, { recursive: true, force: true })
  }
})
