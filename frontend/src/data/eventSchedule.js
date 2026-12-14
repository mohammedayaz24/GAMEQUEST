export const EVENT_INFO = {
  name: 'CHIPS QUEST',
  subtitle: 'THE VELLORE ADVENTURE',
  dateLabel: '15 December 2026',
  timezone: 'Asia/Kolkata',
  // 15 December 2026, 10:00 AM IST (+05:30)
  gatherIso: '2026-12-15T10:00:00+05:30',
  departureIso: '2026-12-15T10:30:00+05:30',
  lunchIso: '2026-12-15T13:00:00+05:30',
  expectedParticipants: 25,
  startLocation: {
    name: 'Vellore New Bus Stand',
    area: 'Green Circle / NH-48, Vellore, Tamil Nadu',
    lat: 12.9346,
    lng: 79.1366,
  },
  destination: {
    name: 'Periyar Park, Vellore',
    area: 'Fort Round Road, Balaji Nagar, Vellore, Tamil Nadu',
    lat: 12.91765,
    lng: 79.12886,
  },
};

export const EVENT_SCHEDULE = [
  {
    id: 'gather',
    time: '10:00 AM',
    title: 'Squad Assembly at Vellore New Bus Stand',
    description:
      'All 25 players check in, lock in their gaming character, and verify GPS readiness.',
    tag: 'Check-In',
  },
  {
    id: 'depart',
    time: '10:30 AM',
    title: 'Quest Departure Towards Periyar Park',
    description:
      'The live race begins! Players share real-time GPS beacons on the 3D adventure map.',
    tag: 'Live Race',
  },
  {
    id: 'chaat',
    time: 'After Arrival',
    title: 'Chips Collection & Viral Chips Chaat Prep',
    description:
      'Every participant contributes their chips packets—mixed fresh with chopped tomatoes, onions, carrots, coriander, lemon juice, and spices.',
    tag: 'Chaat Feast',
  },
  {
    id: 'lunch',
    time: '1:00 PM',
    title: 'Group Games & Lunch Ordering',
    description:
      'Lunch ordering unlocks in-app while squad challenges kick off at the park.',
    tag: 'Orders Open',
  },
  {
    id: 'finale',
    time: 'Afterwards',
    title: 'Lunch, Awards & Park Entertainment',
    description:
      'Celebrate podium winners, unlock final quest badges, and enjoy the afternoon hangout.',
    tag: 'Finale',
  },
];
