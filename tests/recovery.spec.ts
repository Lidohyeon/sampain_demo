import { test, expect, type Page } from '@playwright/test'

const entry = '/?event=40c9d1dd-8023-44c7-af4b-4337972c360b'
const card = '91bdcaef-14ef-486a-9e44-2da0bc8a4f1c'

async function serveEvent(
  page: Page,
  remaining = 300_000,
  boardJoined = () => false,
) {
  let signups = 0
  await page.route('https://*.supabase.co/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/auth/v1/signup') {
      signups++
      return route.fulfill({
        json: {
          access_token: 'test-access',
          refresh_token: 'test-refresh',
          token_type: 'bearer',
          expires_in: 7200,
          user: { id: card, app_metadata: {}, user_metadata: {} },
        },
      })
    }
    if (path === '/rest/v1/rpc/favelt_room') {
      const now = Date.now()
      return route.fulfill({
        json: {
          ownActivity: boardJoined() ? 'board' : null,
          rooms: boardJoined() ? { board: { count: 1, mine: card } } : {},
          cards: [],
          serverNow: new Date(now).toISOString(),
          endsAt: new Date(now + remaining).toISOString(),
        },
      })
    }
    await route.abort()
  })
  return () => signups
}

test('저장 차단 시 가입 전에 안내하고 저장 허용 후 다시 입장한다', async ({
  page,
}) => {
  const signups = await serveEvent(page)
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (!sessionStorage.getItem('allow') && this === localStorage)
        throw new Error('blocked')
      write.call(this, key, value)
    }
  })
  await page.goto(entry + '#/board/new')
  await expect(page.getByRole('alert')).toContainText('사이트 저장 공간')
  expect(signups()).toBe(0)
  await page.evaluate(() => sessionStorage.setItem('allow', '1'))
  await page.getByRole('button', { name: '다시 시도' }).click()
  await expect(page.getByRole('checkbox')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('checkbox')).toBeVisible()
  expect(signups()).toBe(1)
})

for (const offset of [10, -10]) {
  test(
    '휴대폰 시계 오차 ' + offset + '분에서도 서버 기준으로 마감한다',
    async ({ page }) => {
      await serveEvent(page, 2000)
      await page.clock.setFixedTime(new Date(Date.now() + offset * 60_000))
      await page.goto(entry + '#/board/new')
      await expect(page.getByRole('checkbox')).toBeVisible()
      await expect(page.getByRole('alert')).toHaveText('종료된 행사예요.')
    },
  )
}

test('화면 파일 다운로드 실패 후 같은 행사로 다시 들어간다', async ({
  page,
}) => {
  await serveEvent(page)
  await page.route('**/assets/SharedEvent-*.js', (route) => route.abort(), {
    times: 1,
  })
  await page.goto(entry + '#/gallery/new')
  await expect(page.getByRole('alert')).toContainText('연결')
  await page.getByRole('button', { name: '다시 시도' }).click()
  await expect(page.getByRole('checkbox')).toBeVisible()
  await expect(page).toHaveURL(/gallery\/new$/)
})

test('다른 활동을 고르는 중 첫 명함 저장이 끝나면 작성했던 활동 방으로 이동한다', async ({
  page,
}) => {
  let joined = false
  await serveEvent(page, 300_000, () => joined)
  let resume = () => {}
  const pending = new Promise<void>((resolve) => {
    resume = resolve
  })
  await page.route('**/rpc/favelt_save', async (route) => {
    await pending
    joined = true
    await route.fulfill({ json: card })
  })
  await page.goto(entry + '#/board/new')
  await page.getByRole('checkbox').check()
  await page.getByLabel('닉네임').fill('봄')
  await page.getByLabel('이런 얘기 걸어주세요').fill('게임')
  await page.getByLabel('질문 카드 답변').fill('책')
  for (const i of [1, 2, 3]) {
    await page.getByLabel('카테고리 ' + i).selectOption('책')
    await page.getByLabel('좋아하는 것 ' + i, { exact: true }).fill('단편집')
  }
  const sent = page.waitForRequest('**/rpc/favelt_save')
  await page.getByRole('button', { name: '명함 만들기' }).click()
  await sent
  await page.getByRole('link', { name: '활동 선택으로' }).click()
  await page.getByRole('radio', { name: /전시회/ }).check()
  const done = page.waitForResponse('**/rpc/favelt_save')
  resume()
  await (await done).finished()
  await expect(page).toHaveURL(/board\/room$/)
  await expect(page.getByRole('link', { name: '내 활동 방' })).toBeVisible()
})
