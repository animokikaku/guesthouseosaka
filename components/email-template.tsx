import { parseRoomKey } from '@/lib/rooms'
import type { ContactFormData, ContactFormPayload } from '@/lib/schemas/contact-form'
import type { HouseIdentifier } from '@/lib/types'
import { Body, Container, Head, Heading, Hr, Html, Preview, Section, Text } from 'react-email'

const TITLES: Record<ContactFormPayload['type'], string> = {
  tour: '内覧希望',
  'move-in': '入居希望',
  other: 'お問い合わせ'
}

const HOUSE_NAMES: Record<HouseIdentifier, string> = {
  apple: 'アップルハウス',
  lemon: 'レモンハウス',
  orange: 'オレンジハウス'
}

const STAY_DURATIONS: Record<ContactFormData<'move-in'>['stayDuration'], string> = {
  '1-month': '1ヶ月以上',
  '3-months': '3ヶ月以上',
  'long-term': '長期'
}

/** Formats the form's `YYYY-MM-DD` value, which `Date` parses as UTC midnight. */
const formatDate = (date: string) =>
  new Date(date).toLocaleDateString('ja-JP', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC'
  })

/** "オレンジハウス 208号室, …" for the rooms the visitor chose (see `roomKey`). */
const formatRooms = (rooms: string[]) =>
  rooms
    .flatMap((key) => {
      const room = parseRoomKey(key)
      return room ? [`${HOUSE_NAMES[room.house]} ${room.roomNumber}号室`] : []
    })
    .join(', ')

type Line = [label: string, value: string]

/** The lines only some forms have, after the houses. */
function requestLines(payload: ContactFormPayload): Line[] {
  switch (payload.type) {
    case 'tour':
      return [['希望日時', `${formatDate(payload.data.date)} ${payload.data.hour}`]]
    case 'move-in': {
      const { rooms, date, stayDuration } = payload.data
      return [
        ...(rooms.length > 0 ? [['希望部屋', formatRooms(rooms)] satisfies Line] : []),
        ['希望日', formatDate(date)],
        ['滞在期間', STAY_DURATIONS[stayDuration]]
      ]
    }
    case 'other':
      return []
  }
}

function Lines({ lines }: { lines: Line[] }) {
  return lines.map(([label, value]) => (
    <Text key={label} style={text}>
      <strong>{label}:</strong> {value}
    </Text>
  ))
}

/** The staff's notification of a submission: its subject line and its email. */
export function inquiryEmail(payload: ContactFormPayload) {
  const { account, places, message } = payload.data
  const title = TITLES[payload.type]

  return {
    subject: `${title}: ${account.name}`,
    react: (
      <Html>
        <Head />
        <Preview>{`Guesthouse Osakaから新しい${title}が届きました`}</Preview>
        <Body style={main}>
          <Container style={container}>
            <Heading style={h1}>{title}</Heading>
            <Lines
              lines={[
                ['名前', account.name],
                ['メールアドレス', account.email],
                ...(account.phone === '' ? [] : [['電話番号', account.phone] satisfies Line]),
                ['国籍', account.nationality],
                ['性別', account.gender === 'male' ? '男性' : '女性'],
                ['年齢', account.age]
              ]}
            />
            <Hr style={hr} />
            <Lines
              lines={[
                ['希望物件', places.map((house) => HOUSE_NAMES[house]).join(', ')],
                ...requestLines(payload)
              ]}
            />
            <Hr style={hr} />
            <Section>
              <Heading as="h2" style={h2}>
                メッセージ
              </Heading>
              <Text style={paragraph}>{message}</Text>
            </Section>
          </Container>
        </Body>
      </Html>
    )
  }
}

const main = {
  fontFamily:
    '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,"Helvetica Neue",sans-serif'
}
const container = { margin: '0 auto', padding: '20px 0 48px', maxWidth: '580px' }
const heading = { fontWeight: 'bold', padding: '0', color: '#1a1a1a' }
const h1 = { ...heading, fontSize: '24px', margin: '40px 0' }
const h2 = { ...heading, fontSize: '20px', margin: '20px 0' }
const text = { fontSize: '16px', margin: '10px 0', color: '#333' }
const paragraph = { fontSize: '16px', lineHeight: '26px', color: '#333' }
const hr = { borderColor: '#cccccc', margin: '20px 0' }
