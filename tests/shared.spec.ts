import { test, expect } from '@playwright/test'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import ExcelJS from 'exceljs'

const execute = promisify(execFile)
test('두 익명 브라우저가 활동 명함을 공유하고 마감 후에는 열람할 수 없다', async ({
  browser,
  baseURL,
}) => {
  const operator = process.env.FAVELT_QA_OPERATOR_FILE
  test.skip(!operator, '운영자 설정을 지정하면 별도 테스트 행사를 생성합니다.')
  const command = ['--env-file=' + operator, 'scripts/event.mjs']
  const { stdout } = await execute(process.execPath, [
    ...command,
    'open',
    new Date(Date.now() + 86400000).toISOString(),
  ])
  const id = stdout.trim()
  const url = (process.env.FAVELT_QA_SITE ?? baseURL) + '/?event=' + id
  const a = await browser.newContext()
  const b = await browser.newContext()
  const folder = await mkdtemp(join(tmpdir(), 'favelt-export-'))
  const finish = () =>
    execute(process.execPath, [
      ...command,
      'export',
      '--event',
      id,
      '--close-now',
      '--directory',
      folder,
    ])
  let finished = false
  try {
    await expect(
      execute(process.execPath, [
        ...command,
        'export',
        '--event',
        id,
        '--directory',
        folder,
      ]),
    ).rejects.toThrow('아직 진행 중')
    const writer = await a.newPage()
    const visitor = await b.newPage()
    await writer.goto(url + '#/board/new')
    await writer.getByRole('checkbox').check()
    await writer.getByLabel('닉네임').fill('검증 참가자')
    await writer.getByLabel('이런 얘기 걸어주세요').fill('=1+1')
    await writer.getByLabel('질문 카드 답변').fill('test_x0041_name')
    for (const i of [1, 2, 3]) {
      await writer.getByLabel('카테고리 ' + i).selectOption('책')
      await writer
        .getByLabel('좋아하는 것 ' + i, { exact: true })
        .fill('단편집 ' + i)
    }
    await writer.getByRole('button', { name: '명함 만들기' }).click()
    await expect(
      writer.getByRole('heading', { name: '검증 참가자' }),
    ).toBeVisible()
    await expect(writer.getByText('내 명함', { exact: true })).toBeVisible()
    await writer.reload()
    await expect(writer.getByText('내 명함', { exact: true })).toBeVisible()
    await execute(process.execPath, [
      ...command,
      'csv',
      '--event',
      id,
      '--directory',
      folder,
    ])
    const [csv] = await readdir(folder)
    expect(csv).toMatch(/\.csv$/)
    const snapshot = await new ExcelJS.Workbook().csv.readFile(
      join(folder, csv),
    )
    expect(snapshot.rowCount).toBe(2)
    expect(snapshot.getCell('B2').value).toBe('검증 참가자')
    expect(snapshot.getCell('C2').value).toBe("'=1+1")
    await visitor.goto(url + '#/board/room')
    await expect(visitor.getByText('1명 참여 중')).toBeVisible()
    await visitor.getByRole('link', { name: /검증 참가자/ }).click()
    await expect(
      visitor.getByText('참가자 명함', { exact: true }),
    ).toBeVisible()
    await visitor.goto(url + '#/gallery/room')
    await expect(
      visitor.getByText('첫 명함의 주인공이 되어주세요'),
    ).toBeVisible()

    await finish()
    finished = true
    const name = (await readdir(folder)).find((file) => file.endsWith('.xlsx'))
    if (!name) throw new Error('엑셀 파일 없음')
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.readFile(join(folder, name))
    const sheet = workbook.worksheets[0]
    expect(sheet.rowCount).toBe(2)
    expect(sheet.getCell('A2').value).toBe('보드게임')
    expect(sheet.getCell('C2').value).toBe('=1+1')
    expect(sheet.getCell('E2').value).toBe('test_x0041_name')
    expect(sheet.getCell('M2').value).toMatch(
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/,
    )
    await writer.reload()
    await expect(
      writer.getByText('종료됐거나 유효하지 않은 행사예요.'),
    ).toBeVisible()
  } finally {
    await a.close()
    await b.close()
    if (!finished) await finish()
    await rm(folder, { recursive: true, force: true })
  }
})
