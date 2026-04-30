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
        return `✅ New APK updates will now be received in this group.\n`;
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

// --- QUEUE SYSTEM ---
const downloadQueue = [];
let isProcessingQueue = false;

async function processQueue(sock) {
    if (isProcessingQueue) return; 
    isProcessingQueue = true;

    while (downloadQueue.length > 0) {
        const message = downloadQueue.shift(); 
        console.log(`\n⚙️ Processing Queue... Remaining files: ${downloadQueue.length}`);
        await processAndSendApk(message, sock); 
    }

    isProcessingQueue = false; 
    console.log("\n✅ All queued APKs processed successfully! Waiting for new ones...");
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
            const targets = await ApkTarget.find({});

   
            if (targets.length > 0) {
                console.log(`⏳ Notifying WhatsApp...`);
                for (const target of targets) {
                    try {
                        await sock.sendMessage(target.jid, { 
                            text: `⏳ *New Update...*\n\N📦 \`${realFileName}\`.` 
                        });
                    } catch (e) {
                        console.error(`❌ Failed to send downloading notice to: ${target.jid}`);
                    }
                }
            }


            console.log(`⏳ Downloading ${realFileName} from Telegram...`);
            await message.downloadMedia({ outputFile: filePath });
            console.log(`✅ Download Complete: ${realFileName}`);

            if (targets.length > 0) {
                const msgText = message.message || "";
                const appTitle = msgText.split('\n')[0] || realFileName;

                console.log(`📤 Sending APK to ${targets.length} groups...`);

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
                console.log(`✅ Forwarded APK to all groups!`);
            }

    
            await new ApkHistory({ messageId: message.id, fileName: realFileName }).save();

            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
                console.log(`🗑️ Deleted temp file. Server RAM & Disk freed up.`);
            }
        } catch (err) {
            console.error("❌ Error processing APK:", err.message);
        }
    }
}

// --- INITIALIZATION ---
async function initTelegramAutomation(sock) {
    console.log("🚀 APK Automation Initializing...");
    

    const client = new TelegramClient(new StringSession(SESSION_STRING), API_ID, API_HASH, {
        connectionRetries: 15, 
        requestRetries: 10,   
        timeout: 60000,      
        autoReconnect: true  
    });

    await client.start();
    console.log("✅ Telegram Connected Successfully!");

    try {
        const messages = await client.getMessages(TELEGRAM_CHANNEL_ID, { limit: 10 });
        for (const msg of messages) {
            if (msg.document) {
                downloadQueue.push(msg); 
            }
        }
        if (downloadQueue.length > 0) {
            processQueue(sock);
        }
    } catch (err) { console.error("Startup Error:", err.message); }

    client.addEventHandler(async (event) => {
        const message = event.message;
        const chatId = message.chatId ? message.chatId.toString() : "";
        if (chatId === TELEGRAM_CHANNEL_ID || chatId === TELEGRAM_CHANNEL_ID.replace("-100", "")) {
            console.log(`\n[+] New APK detected. Adding to Queue. (Queue size: ${downloadQueue.length + 1})`);
            downloadQueue.push(message); 
            processQueue(sock); 
        }
    }, new NewMessage({}));
}

module.exports = { initTelegramAutomation, addApkTarget, removeApkTarget, getApkTargetCount };
