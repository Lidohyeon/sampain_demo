import { test, expect } from '@playwright/test'

test('활동을 직접 선택해야 작성할 수 있고 작성 전에는 방과 상세를 열 수 없다', async ({
  page,
}) => {
  for (const path of [
    '/',
    '/#/?activity=board',
    '/#/esports/room',
    '/#/esports/cards/minji',
  ]) {
    await page.goto(path)
    await expect(
      page.getByRole('button', { name: '내 명함 만들기' }),
    ).toBeDisabled()
    await expect(page.getByRole('radio')).toHaveCount(3)
    await expect(page.getByRole('radio', { checked: true })).toHaveCount(0)
    await expect(
      page.getByRole('link', { name: '명함 보러 가기' }),
    ).toHaveCount(0)
  }
  await page.getByRole('radio', { name: '전시회', exact: true }).check()
  await page.getByRole('link', { name: '내 명함 만들기' }).click()
  await expect(page).toHaveURL(/gallery\/new$/)
})

test('동의 후 명함을 만들고 같은 브라우저에서 다시 찾는다', async ({
  page,
}) => {
  await page.goto('/#/board/new')
  await page.getByRole('button', { name: '명함 만들기' }).click()
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await expect(page).toHaveURL(/board\/new$/)
  await page.getByRole('checkbox').check()
  await page.getByLabel('닉네임').fill('새봄')
  await page.getByLabel('이런 얘기 걸어주세요').fill('보드게임 한 판 할까요?')
  await page
    .getByLabel('질문 카드', { exact: true })
    .selectOption('나랑 친해지는 방법')
  await page.getByLabel('질문 카드 답변').fill('같이 게임하기')
  for (const [i, c] of ['책', '음악', '운동'].entries()) {
    await page.getByLabel('카테고리 ' + (i + 1)).selectOption(c)
    await page
      .getByLabel('좋아하는 것 ' + (i + 1), { exact: true })
      .fill(['단편집', '피아노', '수영'][i])
  }
  await page.getByLabel(/인스타그램 아이디/).fill('@spring.demo')
  await page.getByRole('button', { name: '명함 만들기' }).click()
  await expect(page.getByRole('heading', { name: '새봄' })).toBeVisible()
  await expect(page.getByText('@spring.demo', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: '@spring.demo' })).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('내 명함', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: '다른 명함 보기' }).click()
  await expect(page.getByRole('link', { name: /내 명함 새봄/ })).toHaveCount(1)
  await page.goto('/#/board/new')
  await expect(page.getByRole('heading', { name: '새봄' })).toBeVisible()
  await page.goto('/#/gallery/room')
  await expect(page).toHaveURL(/board\/room$/)
  await expect(page.getByRole('link', { name: /내 명함 새봄/ })).toBeVisible()
})

test('저장 기한이 지난 명함은 다시 열면 지워진다', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    localStorage.setItem(
      'favelt:demo:v1:board',
      JSON.stringify({
        id: 'old',
        activity: 'board',
        color: 'mint',
        createdAt: '2000-01-01T00:00:00Z',
        nickname: '예전',
        talk: '안녕',
        question: '요즘 푹 빠진 것',
        answer: '축구',
        favorites: Array(3).fill({ category: '책', text: '단편집' }),
        instagram: '',
      }),
    )
  })
  await page.reload()
  await expect(
    page.getByRole('button', { name: '내 명함 만들기' }),
  ).toBeDisabled()
  expect(
    await page.evaluate(() => localStorage.getItem('favelt:demo:v1:board')),
  ).toBeNull()
})
