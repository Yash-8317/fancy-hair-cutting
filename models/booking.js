const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema({
    name: String,
    phone: String,
    service: String,
    price: Number,
    date: String,
    time: String,
    isRegular: { type: Boolean, default: false },
    lastReminderSentAt: {
    type: Date,
    default: null
    },
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model("Booking", bookingSchema);
