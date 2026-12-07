// @vitest-environment node

import type { ContactFormData, ContactFormPayload } from '@/lib/schemas/contact-form'
import { render } from 'react-email'
import { inquiryEmail } from '../email-template'

const account: ContactFormData<'other'>['account'] = {
  name: 'Jo Tanaka',
  age: '25',
  gender: 'female',
  nationality: 'France',
  email: 'jo@example.com',
  phone: ''
}

const base: ContactFormData<'other'> = {
  places: ['orange', 'apple'],
  account,
  message: 'Is there a room in March?',
  privacyPolicy: true
}

/** The email as staff read it, one line per entry. */
async function text(payload: ContactFormPayload) {
  const plain = await render(inquiryEmail(payload).react, { plainText: true })
  return plain
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

describe('inquiry emails', () => {
  it('gives staff the sender, the houses and the message in Japanese', async () => {
    const lines = await text({ type: 'other', data: base })

    expect(lines).toEqual(
      expect.arrayContaining([
        'お問い合わせ',
        '名前: Jo Tanaka',
        'メールアドレス: jo@example.com',
        '国籍: France',
        '性別: 女性',
        '年齢: 25',
        '希望物件: オレンジハウス, アップルハウス',
        'Is there a room in March?'
      ])
    )
  })

  it('lists a phone number only when the sender gave one', async () => {
    expect((await text({ type: 'other', data: base })).join('\n')).not.toContain('電話番号')

    const withPhone = { ...base, account: { ...account, phone: '+81 90 1234 5678' } }
    expect(await text({ type: 'other', data: withPhone })).toContain('電話番号: +81 90 1234 5678')
  })

  // The suite runs behind UTC (see vitest.config.mts), so this also pins the
  // date to the one the visitor picked rather than the server's local day.
  it('adds the requested visit date and time to a tour request', async () => {
    const lines = await text({ type: 'tour', data: { ...base, date: '2099-03-01', hour: '14:00' } })

    expect(lines).toEqual(expect.arrayContaining(['内覧希望', '希望日時: 2099年3月1日 14:00']))
  })

  it('adds the move-in date and length of stay to a move-in request', async () => {
    const lines = await text({
      type: 'move-in',
      data: { ...base, rooms: [], date: '2099-03-01', stayDuration: '3-months' }
    })

    expect(lines).toEqual(
      expect.arrayContaining(['入居希望', '希望日: 2099年3月1日', '滞在期間: 3ヶ月以上'])
    )
    expect(lines.some((line) => line.startsWith('希望部屋'))).toBe(false)
  })

  it('names the rooms a move-in request asks for, each with its house', async () => {
    const lines = await text({
      type: 'move-in',
      data: {
        ...base,
        rooms: ['orange-208', 'apple-402'],
        date: '2099-03-01',
        stayDuration: '3-months'
      }
    })

    expect(lines).toContain('希望部屋: オレンジハウス 208号室, アップルハウス 402号室')
  })
})
