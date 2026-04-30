const { TelegramClient } = require("telegram");
const { StringSession } = require("telegram/sessions");
const { NewMessage } = require("telegram/events");
const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");

// --- CONFIGURATION ---
const API_ID = parseInt(process.env.TELEGRAM_API_ID);
const API_HASH = process.env.TELEGRAM_API_HASH;
const SESSION_STRING = process.env.TELEGRAM_SESSION_STRING;
const TELEGRAM_CHANNEL_ID = process.env.TELEGRAM_CHANNEL_ID;

// --- MONGODB SCHEMA ---
const apkHistorySchema = new mongoose.Schema({
    messageId: { type: Number, unique: true },
    fileName: String,
    sentAt: { type: Date, default: Date.now }
});
const ApkHistory = mongoose.model("ApkHistory", apkHistorySchema);

const apkTargetSchema = new mongoose.Schema({
    jid: { type: String, unique: true },
    addedAt: { type: Date, default: Date.now }
});
const ApkTarget = mongoose.model("ApkTarget", apkTargetSchema);

// --- TARGET MANAGEMENT FUNCTIONS ---

async function addApkTarget(sock, jid) {
    try {
        if (!jid.endsWith('@g.us')) {
            return "⚠️ This is not a Group JID. Please use this command within a group.";
        }
        await new ApkTarget({ jid: jid }).save();
        return `✅ New APK updates will now be received in this group.
`;
    } catch (err) {
        if (err.code === 11000) return "⚠️ This group is already added.";
        return `❌ Error: ${err.message}`;
    }
}

async function removeApkTarget(jid) {
    try {
        const result = await ApkTarget.findOneAndDelete({ jid: jid });
        return !!result;
    } catch (err) { return false; }
}

async function getApkTargetCount() {
    return await ApkTarget.countDocuments();
}

// --- APK PROCESSING & SENDING ---

async function processAndSendApk(message, sock) {
    if (!message.document) return;

    const attributes = message.document.attributes || [];
    let realFileName = "";

    for (const attr of attributes) {
        if (attr.className === "DocumentAttributeFilename") {
            realFileName = attr.fileName;
        }
    }

    if (!realFileName) realFileName = `update_${message.id}.apk`;

    if (realFileName.toLowerCase().endsWith(".apk")) {
        const exists = await ApkHistory.findOne({ messageId: message.id });
        if (exists) return;

        console.log(`\n[📩] New APK Found: ${realFileName}`);

        try {
            const filePath = path.join(__dirname, realFileName);
            console.log(`⏳ Downloading ${realFileName}...`);
            await message.downloadMedia({ outputFile: filePath });

            const targets = await ApkTarget.find({});

            if (targets.length > 0) {
                const msgText = message.message || "";
                const appTitle = msgText.split('\n')[0] || realFileName;

                console.log(`📤 Sending to ${targets.length} groups...`);

                const botJid = sock.user.id.split(':')[0] + '@s.whatsapp.net';
                const sentMsg = await sock.sendMessage(botJid, {
                    document: fs.readFileSync(filePath),
                    mimetype: "application/vnd.android.package-archive",
                    fileName: realFileName,
                    caption: `📥 *${appTitle}*\n\n📦 \`${realFileName}\` \n\n> 🚀 Powered by Syntiox`
                });

                for (const target of targets) {
                    try {
                        await sock.sendMessage(target.jid, { forward: sentMsg });
                    } catch (e) {
                        console.error(`❌ Failed: ${target.jid}`);
                    }
                }
                console.log(`✅ Forwarded to all groups!`);
            }

            await new ApkHistory({ messageId: message.id, fileName: realFileName }).save();

            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
                console.log(`🗑️ Deleted temp file.\n`);
            }
        } catch (err) {
            console.error("❌ Error:", err.message);
        }
    }
}

// --- INITIALIZATION ---

async function initTelegramAutomation(sock) {
    console.log("🚀 APK Automation Initializing...");
    const client = new TelegramClient(new StringSession(SESSION_STRING), API_ID, API_HASH, {
        connectionRetries: 5,
    });

    await client.start();
    console.log("✅ Telegram Connected!");

    try {
        const messages = await client.getMessages(TELEGRAM_CHANNEL_ID, { limit: 10 });
        for (const msg of messages) {
            if (msg.document) {
                await processAndSendApk(msg, sock);
                break;
            }
        }
    } catch (err) { console.error("Startup Error:", err.message); }

    client.addEventHandler(async (event) => {
        const message = event.message;
        const chatId = message.chatId ? message.chatId.toString() : "";
        if (chatId === TELEGRAM_CHANNEL_ID || chatId === TELEGRAM_CHANNEL_ID.replace("-100", "")) {
            await processAndSendApk(message, sock);
        }
    }, new NewMessage({}));
}

module.exports = { initTelegramAutomation, addApkTarget, removeApkTarget, getApkTargetCount };