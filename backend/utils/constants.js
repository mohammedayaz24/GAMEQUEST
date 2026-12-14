const VALID_CHARACTER_IDS = [
  'ninja',
  'astronaut',
  'warrior',
  'explorer',
  'robot',
  'hacker',
  'pirate',
  'detective',
  'alien',
  'superhero',
  'gamer',
  'adventurer',
];

const PLAYER_STATUSES = [
  'Registered',
  'Ready',
  'Travelling',
  'Reached Destination',
  'Disconnected',
];

const EVENT_STATUSES = ['Scheduled', 'Active', 'Paused', 'Completed'];

const ORDER_STATUSES = ['Submitted', 'Confirmed', 'Preparing', 'Completed'];

const ACHIEVEMENT_TYPES = [
  'Early Bird',
  'First Arrival',
  'Explorer',
  'Chips Collector',
];

const DEFAULT_EVENT_ID = 'chips-quest-vellore-2026';

const PARTICIPANTS_ROOM = 'event:participants';
const ADMIN_ROOM = 'event:admin';

module.exports = {
  VALID_CHARACTER_IDS,
  PLAYER_STATUSES,
  EVENT_STATUSES,
  ORDER_STATUSES,
  ACHIEVEMENT_TYPES,
  DEFAULT_EVENT_ID,
  PARTICIPANTS_ROOM,
  ADMIN_ROOM,
};
