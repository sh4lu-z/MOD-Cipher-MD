const mongoose = require('mongoose');

// --- 📊 CHANNELS & SETTINGS SCHEMA ---
const channelSchema = new mongoose.Schema({

    jid: { type: String, required: true },

    name: { type: String, default: 'Syntiox Channel' },


    category: { type: String, required: true, unique: true },

    isActive: { type: Boolean, default: true }
});

const Channel = mongoose.model('Channel', channelSchema);

module.exports = { Channel };
