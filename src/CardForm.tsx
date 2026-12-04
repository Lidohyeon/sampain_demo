import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowRight } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import {
  categories,
  questions,
  detailsSchema,
  saveMine,
  type Activity,
  type Details,
} from './cards'
import { Back, ActivityIcon } from './screens'

export function CardForm({
  activity,
  endsAt,
  save,
}: {
  activity: Activity
  endsAt?: string
  save?: (details: Details, consent: boolean) => Promise<string>
}) {
  const navigate = useNavigate()
  const mounted = useRef(false)
  useLayoutEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const data = new FormData(event.currentTarget)
    const instagram = String(data.get('instagram') ?? '')
      .trim()
      .replace(/^@/, '')
    const details = detailsSchema.safeParse({
      nickname: data.get('nickname'),
      talk: data.get('talk'),
      question: data.get('question'),
      answer: data.get('answer'),
      favorites: [0, 1, 2].map((i) => ({
        category: data.get('category' + i),
        text: data.get('favorite' + i),
      })),
      instagram,
    })
    if (!details.success) {
      setError(
        '빈칸이나 공백만 입력한 항목을 확인해 주세요. 인스타그램 아이디에는 영문, 숫자, 점, 밑줄을 쓸 수 있어요.',
      )
      return
    }
    try {
      setSaving(true)
      setError('')
      const card = save
        ? {
            activity: activity.id,
            id: await save(details.data, data.get('consent') === 'on'),
          }
        : await saveMine(activity, details.data)
      if (!mounted.current) return
      navigate(
        card.activity === activity.id
          ? '/' + card.activity + '/cards/' + card.id
          : '/' + card.activity + '/room',
        { replace: true },
      )
    } catch (cause) {
      if (!mounted.current) return
      setSaving(false)
      setError(
        save && cause instanceof Error
          ? cause.message
          : '브라우저에 명함을 저장하지 못했어요. 저장 공간 설정을 확인하고 다시 시도해 주세요.',
      )
    }
  }
  return (
    <main className="page form-page">
      <Back to={'/?activity=' + activity.id}>활동 선택으로</Back>
      <div className="form-head">
        <h1>내 명함 만들기</h1>
        <span>
          <ActivityIcon activity={activity} size={16} />
          {activity.name}
        </span>
      </div>
      <form onSubmit={submit}>
        <label className="consent">
          <input type="checkbox" name="consent" required />
          <span>
            <strong>정보 활용에 동의해요 (필수)</strong>
            <small>
              {endsAt
                ? `행사 링크로 같은 활동을 선택한 참가자가 ${new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' }).format(new Date(endsAt))}(한국시간)까지 내 명함을 볼 수 있어요. 운영자가 실험 결과를 엑셀로 저장하고 서버 명함을 삭제해요. 엑셀은 실험 종료 후 7일 이내 삭제해요.`
                : '이 데모는 입력 내용을 이 브라우저에만 저장해요. 다음 날 다시 열면 삭제돼요.'}
            </small>
          </span>
        </label>
        <label>
          닉네임
          <input
            name="nickname"
            required
            maxLength={12}
            placeholder="모임에서 불리고 싶은 이름"
          />
        </label>
        <label>
          이런 얘기 걸어주세요
          <input
            name="talk"
            required
            maxLength={56}
            placeholder={activity.subject}
          />
        </label>
        <fieldset>
          <legend>질문 카드 하나 골라 답하기</legend>
          <select name="question" aria-label="질문 카드">
            {questions.map((q) => (
              <option key={q}>{q}</option>
            ))}
          </select>
          <input
            aria-label="질문 카드 답변"
            name="answer"
            required
            maxLength={48}
            placeholder="내 답을 한 줄로 적어주세요"
          />
        </fieldset>
        <fieldset>
          <legend>좋아하는 것 3개</legend>
          {[0, 1, 2].map((i) => (
            <div className="pair" key={i}>
              <select
                name={'category' + i}
                aria-label={'카테고리 ' + (i + 1)}
                required
                defaultValue=""
              >
                <option value="" disabled>
                  분류 선택
                </option>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <input
                aria-label={'좋아하는 것 ' + (i + 1)}
                name={'favorite' + i}
                required
                maxLength={24}
                placeholder="한 줄로 적기"
              />
            </div>
          ))}
        </fieldset>
        <label>
          <span>
            인스타그램 아이디 <small>(선택)</small>
          </span>
          <input
            name="instagram"
            maxLength={31}
            placeholder="적지 않아도 괜찮아요"
            autoCapitalize="none"
            spellCheck={false}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="btn primary" type="submit" disabled={saving}>
          {saving ? '저장 중…' : '명함 만들기'}
          <ArrowRight className="end" size={18} />
        </button>
      </form>
    </main>
  )
}
