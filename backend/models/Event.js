const mongoose = require('mongoose');
const { DEFAULT_EVENT_ID, EVENT_STATUSES } = require('../utils/constants');

const locationPointSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
  },
  { _id: false }
);

const eventSchema = new mongoose.Schema(
  {
    eventId: {
      type: String,
      required: true,
      unique: true,
      default: DEFAULT_EVENT_ID,
    },
    eventName: {
      type: String,
      required: true,
      default: 'CHIPS QUEST — The Vellore Adventure',
    },
    eventDate: {
      type: String,
      required: true,
      default: '2026-12-15T10:00:00+05:30',
    },
    startLocation: {
      type: locationPointSchema,
      required: true,
    },
    destination: {
      type: locationPointSchema,
      required: true,
    },
    eventStatus: {
      type: String,
      enum: EVENT_STATUSES,
      default: 'Scheduled',
    },
    trackingEnabled: {
      type: Boolean,
      default: true,
    },
    geofenceRadiusMeters: {
      type: Number,
      default: 120,
      min: 25,
      max: 1000,
    },
    lunchOrderingEnabled: {
      type: Boolean,
      default: false,
    },
    lunchOrderingLocked: {
      type: Boolean,
      default: false,
    },
    arrivedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Event', eventSchema);
