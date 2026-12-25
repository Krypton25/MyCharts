import type { CentralBankId, RateMeeting } from './rateWatch'

// Days of the coming rate decisions, as each bank publishes them a year ahead (read on 24 December 2026). To complete
// once a year, in the summer: past the last one, the tile says no date.
//   federalreserve.gov/monetarypolicy/fomccalendars.htm (second day; October 2027 is a strategy meeting, no decision)
//   bankofcanada.ca, "schedule for policy interest rate announcements"
//   ecb.europa.eu/press/calendars/mgcgc (second day of the monetary policy meetings)
//   bankofengland.co.uk/monetary-policy/upcoming-mpc-dates (2028 provisional)
//   boj.or.jp/en/mopo/mpmsche_minu (second day; no fixed hour, around noon)
interface Schedule {
  zone: string
  hour: string // of the announcement, on the clock of the bank
  dayOnly?: true // no fixed hour
  days: string
}
const SCHEDULES: Record<CentralBankId, Schedule> = {
  fed: {
    zone: 'America/New_York',
    hour: '14:00',
    days: '2027-01-27 2027-03-17 2027-04-28 2027-06-09 2027-07-28 2027-09-15 2027-11-17 2028-01-26'
  },
  boc: {
    zone: 'America/Toronto',
    hour: '09:45',
    days: '2027-01-27 2027-03-03 2027-04-28 2027-06-02 2027-07-21 2027-09-08 2027-10-27 2027-12-08'
  },
  ecb: {
    zone: 'Europe/Berlin',
    hour: '14:15',
    days: '2027-02-04 2027-03-18 2027-04-29 2027-06-10 2027-07-22 2027-09-09 2027-10-28 2027-12-16 2028-02-03'
  },
  boe: {
    zone: 'Europe/London',
    hour: '12:00',
    days: '2027-02-04 2027-03-18 2027-04-29 2027-06-17 2027-07-29 2027-09-16 2027-11-04 2027-12-16 2028-02-03'
  },
  boj: {
    zone: 'Asia/Tokyo',
    hour: '12:00',
    dayOnly: true,
    days: '2027-01-22 2027-03-18 2027-04-28 2027-06-11 2027-07-22 2027-09-22 2027-10-29 2027-12-17'
  }
}

// The instant a clock of `zone` shows this day and hour
export function wallTime(day: string, hour: string, zone: string): number {
  const asUtc = Date.parse(`${day}T${hour}:00Z`)
  const shown = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone,
    dateStyle: 'short',
    timeStyle: 'medium'
  }).format(asUtc)
  return asUtc - (Date.parse(`${shown.replace(' ', 'T')}Z`) - asUtc)
}

export function allMeetings(bank: CentralBankId): RateMeeting[] {
  const { zone, hour, dayOnly, days } = SCHEDULES[bank]
  return days.split(' ').map((day) => ({ time: wallTime(day, hour, zone), dayOnly }))
}
const JUST_DECIDED_MS = 3600_000
export const nextMeetings = (bank: CentralBankId, now: number, count = 4): RateMeeting[] =>
  allMeetings(bank)
    .filter((m) => m.time > now - JUST_DECIDED_MS)
    .slice(0, count)
