const Event = require('../models/Event');
const { DEFAULT_EVENT_ID } = require('../utils/constants');

async function getOrCreateEvent() {
  let eventDoc = await Event.findOne({ eventId: DEFAULT_EVENT_ID });
  if (!eventDoc) {
    eventDoc = await Event.create({
      eventId: DEFAULT_EVENT_ID,
      eventName: 'CHIPS QUEST — The Vellore Adventure',
      eventDate: '2026-12-15T10:00:00+05:30',
      startLocation: {
        name: process.env.EVENT_START_NAME || 'Vellore New Bus Stand',
        lat: Number(process.env.EVENT_START_LAT || 12.9346),
        lng: Number(process.env.EVENT_START_LNG || 79.1366),
      },
      destination: {
        name: process.env.EVENT_DEST_NAME || 'Periyar Park, Vellore',
        lat: Number(process.env.EVENT_DEST_LAT || 12.91765),
        lng: Number(process.env.EVENT_DEST_LNG || 79.12886),
      },
      geofenceRadiusMeters: Number(process.env.GEOFENCE_RADIUS_METERS || 120),
    });
  }
  return eventDoc;
}

module.exports = { getOrCreateEvent };
