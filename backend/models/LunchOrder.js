const mongoose = require('mongoose');
const { ORDER_STATUSES } = require('../utils/constants');

const lunchOrderSchema = new mongoose.Schema(
  {
    orderId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    playerId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    playerName: {
      type: String,
      required: true,
      trim: true,
    },
    orderDescription: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 300,
    },
    additionalInstructions: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
    orderStatus: {
      type: String,
      enum: ORDER_STATUSES,
      default: 'Submitted',
      index: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('LunchOrder', lunchOrderSchema);
