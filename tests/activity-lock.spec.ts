import { test, expect, type Page } from '@playwright/test'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const run = promisify(execFile)

async function fillCard(page: Page, url: string, nickname: string) {
  await page.goto(url)
  await page.getByRole('checkbox').check()
  await page.getByLabel('닉네임').fill(nickname)
  await page.getByLabel('이런 얘기 걸어주세요').fill('대화')
  await page.getByLabel('질문 카드 답변').fill('책')
  for (const i of [1, 2, 3]) {
    await page.getByLabel('카테고리 ' + i).selectOption('책')
    await page.getByLabel('좋아하는 것 ' + i, { exact: true }).fill('단편집')
  }
}

test('첫 저장만 성공하고 QR과 다른 방 링크는 내 활동 방으로 돌아온다', async ({
  browser,
  baseURL,
}) => {
  const operator = process.env.FAVELT_QA_OPERATOR_FILE
  test.skip(!operator, '운영자 설정이 있는 별도 테스트 행사에서 실행합니다.')
  test.setTimeout(90000)
  const cmd = ['--env-file=' + operator, 'scripts/event.mjs']
  const dir = await mkdtemp(join(tmpdir(), 'activity-lock-'))
  const { stdout } = await run(process.execPath, [
    ...cmd,
    'open',
    new Date(Date.now() + 3600000).toISOString(),
  ])
  const id = stdout.trim()
  const qr = (process.env.FAVELT_QA_SITE ?? baseURL) + '/?event=' + id
  const user = await browser.newContext()
  const other = await browser.newContext()
  try {
    const gallery = await other.newPage()
    await fillCard(gallery, qr + '#/gallery/new', '전시 참가자')
    await gallery.getByRole('button', { name: '명함 만들기' }).click()
    await expect(
      gallery.getByRole('heading', { name: '전시 참가자' }),
    ).toBeVisible()
    const otherCard = gallery.url()

    const board = await user.newPage()
    await board.goto(qr + '#/esports/new')
    await board.getByRole('link', { name: '활동 선택으로' }).click()
    await board.goto(otherCard)
    await expect(
      board.getByRole('button', { name: '내 명함 만들기' }),
    ).toBeDisabled()
    await expect(board.getByText('전시 참가자')).toHaveCount(0)
    const esports = await user.newPage()
    await fillCard(board, qr + '#/board/new', '보드 참가자')
    await fillCard(esports, qr + '#/esports/new', '게임 참가자')

    // Hold both submissions until both tabs have sent their request.
    let submitted = 0
    let release = () => {}
    const both = new Promise<void>((resolve) => {
      release = resolve
    })
    await user.route('**/rpc/favelt_save', async (route) => {
      if (++submitted === 2) release()
      await both
      await route.continue()
    })
    const responses = await Promise.all(
      [board, esports].map(async (page) => {
        const response = page.waitForResponse('**/rpc/favelt_save')
        await page.getByRole('button', { name: '명함 만들기' }).click()
        return response
      }),
    )
    expect(responses.filter((response) => response.ok())).toHaveLength(1)
    const failed = responses.find((response) => !response.ok())
    expect(await failed?.json()).toMatchObject({ message: 'ACTIVITY_LOCKED' })
    const boardWon = responses[0].ok()
    const winner = boardWon ? board : esports
    const loser = boardWon ? esports : board
    const activity = boardWon ? 'board' : 'esports'
    const ownRoom = qr + '#/' + activity + '/room'
    await expect(
      winner.getByRole('heading', {
        name: boardWon ? '보드 참가자' : '게임 참가자',
      }),
    ).toBeVisible()
    await expect(loser).toHaveURL(ownRoom)

    for (const target of [
      qr,
      qr + '#/?activity=gallery',
      qr + '#/gallery/room',
      otherCard,
      qr + '#/gallery/new',
    ]) {
      await winner.goto(target)
      await expect(winner).toHaveURL(ownRoom)
      await expect(
        winner.getByRole('link', { name: /내 명함/ }).first(),
      ).toBeVisible()
      await expect(winner.getByText('전시 참가자')).toHaveCount(0)
      await expect(winner.getByText('활동 바꾸기')).toHaveCount(0)
    }
    // Verify the actual response, even when a different room contains another person's card.
    const payload = winner.waitForResponse(
      (res) =>
        res.url().endsWith('/rpc/favelt_room') &&
        res.request().postDataJSON().p_activity === 'gallery',
    )
    await winner.goto(qr + '#/gallery/room')
    expect(await (await payload).json()).toMatchObject({
      ownActivity: activity,
      cards: [],
    })
    await expect(winner).toHaveURL(ownRoom)
    await winner.reload()
    await expect(winner.getByRole('link', { name: '내 활동 방' })).toBeVisible()
    await winner.getByRole('link', { name: '내 명함 보기' }).click()
    await winner.goBack()
    await expect(winner).toHaveURL(ownRoom)
  } finally {
    await Promise.all([user.close(), other.close()])
    try {
      await run(process.execPath, [
        ...cmd,
        'export',
        '--event',
        id,
        '--close-now',
        '--directory',
        dir,
      ])
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  }
})
