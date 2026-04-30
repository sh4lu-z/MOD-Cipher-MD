require('dotenv').config();

const {
    default: makeWASocket,
    fetchLatestBaileysVersion,
    useMultiFileAuthState,
    delay,
    DisconnectReason
} = require('sandes-baileys-v2');

const mongoose = require('mongoose');
const pino = require('pino');
const cron = require('node-cron');
const express = require('express');
const { useMongoDBAuthState } = require('./mongoAuth');
const { Channel } = require('./models');
const { getTikTokInfo } = require('./tiktok');
const QRCode = require('qrcode');
const Jimp = require('jimp');
const axios = require('axios');

const { initTelegramAutomation, addApkTarget, removeApkTarget } = require('./telegram_logic');
const { initNewsAutomation, addNewsTarget, getNewsTargetCount, removeNewsTarget } = require('./news_logic');
const { handleSmartFilter } = require('./smart_filter');

const app = express();
let qrCodeImage = null;
const port = process.env.PORT || 8000;

// --- 🌐 SERVER SETUP ---
app.get('/', (req, res) => res.send('Syntiox Bot is running! 🚀'));
app.get('/qr', async (req, res) => {
    if (!qrCodeImage) return res.send("<h1>QR Code එක ලැබී නැත. Refresh කරන්න.</h1>");
    res.send(`<html><body style="background: #f0f2f5; display: flex; align-items: center; justify-content: center; height: 100vh;"><img src="${qrCodeImage}" style="width: 300px; height: 300px; border-radius: 10px; box-shadow: 0 4px 10px rgba(0,0,0,0.1);"/></body></html>`);
});
app.get('/logout', async (req, res) => {
    try {
        await mongoose.connection.db.collection('auths').deleteMany({ id: process.env.SESSION_ID });
        res.send("<h1>Session Cleared!</h1>");
        process.exit(0);
    } catch (err) { res.send(err.message); }
});
app.listen(port, () => console.log(`🌍 Server on port ${port}`));

// --- 🤖 BOT LOGIC ---
async function startBot() {
    await mongoose.connect(process.env.MONGODB_URL);
    const { state, saveCreds } = await useMongoDBAuthState(process.env.SESSION_ID);
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
        version,
        auth: state,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false,
        browser: ["Ubuntu", "Chrome", "20.0.04"],
        markOnlineOnConnect: false,
        generateHighQualityLinkPreview: false,
        syncFullHistory: false,
        connectTimeoutMs: 60000,
        defaultQueryTimeoutMs: 60000,
        keepAliveIntervalMs: 10000,
        retryRequestDelayMs: 5000,


        patchMessageBeforeVerting: (message) => {
            const requiresPatch = !!(message.buttonsMessage || message.interactiveMessage);
            if (requiresPatch) {
                message = {
                    viewOnceMessage: {
                        message: {
                            messageContextInfo: { deviceListMetadataVersion: 2, deviceListMetadata: {} },
                            ...message,
                        },
                    },
                };
            }
            return message;
        },

        getMessage: async (key) => {
            if (global.MESSAGE_STORE) {
                try {
                    const msg = await global.MESSAGE_STORE.loadMessage(key.remoteJid, key.id);
                    return msg?.message || undefined;
                } catch (e) {
                    return undefined;
                }
            }
            return { conversation: "Hello" };
        },
        msgRetryCounterCache: new Map(),
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (up) => {
        const { connection, lastDisconnect, qr } = up;
        if (qr) qrCodeImage = await QRCode.toDataURL(qr);
        if (connection === 'close') {
            const reason = lastDisconnect?.error?.output?.statusCode;
            if (reason !== DisconnectReason.loggedOut) {
                console.log("🔄 Reconnecting...");
                setTimeout(startBot, 5000);
            }
        } else if (connection === 'open') {
            qrCodeImage = null;
            console.log('✅ Syntiox Bot Live!');
            initNewsAutomation(sock);
            initTelegramAutomation(sock);
        }
    });

    // --- 💬 COMMANDS & LINK DETECTION ---
    sock.ev.on('messages.upsert', async m => {
        const msg = m.messages[0];
        if (!msg.message || msg.key.fromMe) return;

        const from = msg.key.remoteJid;
        const sender = msg.key.participant || from;
        const text = (msg.message.conversation || msg.message.extendedTextMessage?.text || "").trim();

        // 🔴 --- SMART FILTER INTERCEPTOR --- 🔴
        let processedText = text;
        if (msg.message?.interactiveResponseMessage) {
            const responseJson = JSON.parse(msg.message.interactiveResponseMessage.nativeFlowResponseMessage.paramsJson);
            processedText = responseJson.id;
        } else if (msg.message?.templateButtonReplyMessage) {
            processedText = msg.message.templateButtonReplyMessage.selectedId;
        }

        const isFiltered = await handleSmartFilter(sock, msg, from, processedText);
        if (isFiltered) return;
        // ---------------------------------------------------------------------------------

        const tiktokRegex = /https?:\/\/(vm|www|vt)\.tiktok\.com\/[^\s,]+/gi;
        const isTiktok = processedText.match(tiktokRegex);

        if (isTiktok) {
            const config = await Channel.findOne({ category: 'manual_forward_' + sender });

            if (config) {
                const url = isTiktok[0];
                console.log(`🔍 TikTok Link detected: ${url}`);

                try {
                    const info = await getTikTokInfo(url);
                    if (info && info.videoUrl) {
                        const cleanTitle = info.title.replace(/#\S+/g, '').trim();
                        try {
                            console.log(`⏳ Downloading video from TikTok...`);
                            const videoRes = await axios.get(info.videoUrl, {
                                responseType: 'arraybuffer',
                                headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
                            });

                            console.log(`📤 Sending video to WhatsApp...`);
                            await sock.sendMessage(config.jid, {
                                video: Buffer.from(videoRes.data),
                                caption: cleanTitle || "> Powered by Syntiox❤️🌐",
                                mimetype: 'video/mp4'
                            });
                            console.log(`✅ Manual Forward Success: Sent to ${config.jid}`);
                        } catch (err) {
                            console.log(`⚠️ Failed to download or send video:`, err.message);
                        }
                    } else {
                        console.log(`⚠️ Could not fetch video info for: ${url}`);
                    }
                } catch (e) {
                    console.log("❌ Manual Forwarding Error:", e.message);
                }
                return;
            }
        }

        // 2. Commands (Must start with /)
        if (!processedText.startsWith('/')) return;
        const args = processedText.split(" ");
        const command = args[0].toLowerCase();

        if (command === '/addnews') {

            const targetJid = args[1] || from;

            const replyMsg = await addNewsTarget(sock, targetJid);
            return sock.sendMessage(from, { text: replyMsg });
        }

        // /setup [Channel_JID]
        if (command === '/setup') {
            const targetJid = args[1];
            if (!targetJid || !targetJid.includes('@')) return sock.sendMessage(from, { text: "❌!" });
            await Channel.findOneAndUpdate(
                { category: 'manual_forward_' + sender },
                { jid: targetJid, name: 'Manual Link Forwarder', isActive: true, category: 'manual_forward_' + sender },
                { upsert: true }
            );
            return sock.sendMessage(from, { text: `✅  ${targetJid} number lock!` });
        }



        // /chinfo [Link]
        if (command === '/chinfo') {
            const link = args[1];
            if (!link?.includes('channel/')) return;
            const code = link.split('channel/')[1];
            const meta = await sock.newsletterMetadata("invite", code);
            return sock.sendMessage(from, { text: `📊 *Channel Info*\n🆔 ${meta.id}\n📌 ${meta.name}\n👥 ${meta.subscribers}` });
        }

        // /testapk (To manually test APK upload)
        if (command === '/setapk') {
            const reply = await addApkTarget(sock, from);
            return sock.sendMessage(from, { text: reply });
        }
        if (command === '/delapk') {
            const isRemoved = await removeApkTarget(from);
            const reply = isRemoved ? "✅ " : "❌ ";
            return sock.sendMessage(from, { text: reply });
        }

        // /status, /jid, /delct
        if (command === '/status') {
            const manualCount = await Channel.countDocuments();
            const newsCount = await getNewsTargetCount();
            return sock.sendMessage(from, { text: `📊 *Syntiox Bot Status*\n\n🔹 Manual Forwarders: ${manualCount}\n📰 News Targets: ${newsCount}` });
        }
        if (command === '/jid') return sock.sendMessage(from, { text: `🆔 Chat JID: ${from}\n👤 Sender JID: ${sender}` });
        if (command === '/delct') {
            const targetJid = args[1] || from;
            let msg = "🛑 *සෙටප් ඉවත් කිරීම*\n\n";

            const removedManual = await Channel.findOneAndDelete({ category: 'manual_forward_' + sender });
            if (removedManual) msg += "🔹 Manual Forwarding ඉවත් කළා.\n";

            const removedNews = await removeNewsTarget(targetJid);
            if (removedNews) msg += "📰 News Auto Poster ඉවත් කළා.\n";

            if (!removedManual && !removedNews) msg += "⚠️ ඉවත් කිරීමට කිසිවක් හමු වුණේ නෑ.";

            return sock.sendMessage(from, { text: msg });
        }
    });
}

startBot();
