const { GoogleGenAI } = require("@google/genai");
const mongoose = require("mongoose");

// --- CONFIGURATION ---
const GEMINI_KEYS = process.env.GEMINI_API_KEYS ? process.env.GEMINI_API_KEYS.split(',') : [
    "",
    ""
];

const RSS_FEEDS = [
    "https://api.rss2json.com/v1/api.json?rss_url=https://feeds.feedburner.com/TheHackersNews",
    "https://api.rss2json.com/v1/api.json?rss_url=https://www.bleepingcomputer.com/feed/",
    "https://api.rss2json.com/v1/api.json?rss_url=https://huggingface.co/blog/feed.xml",
    "https://api.rss2json.com/v1/api.json?rss_url=https://www.darkreading.com/rss.xml",
    "https://api.rss2json.com/v1/api.json?rss_url=https://krebsonsecurity.com/feed/",
    "https://api.rss2json.com/v1/api.json?rss_url=https://www.cisa.gov/cybersecurity-advisories/all.xml"
];

let currentKeyIndex = 0;

// --- DATABASE SCHEMAS ---
// 1. යවන්න ඕනේ Groups/Channels වල IDs සේව් කරන තැන
const targetSchema = new mongoose.Schema({
    jid: { type: String, unique: true },
    addedAt: { type: Date, default: Date.now }
});
const NewsTarget = mongoose.model("NewsTarget", targetSchema);

// 2. AI එකෙන් හදපු News ටික මතක තියාගන්න තැන (Images එක්කම)
const newsHistorySchema = new mongoose.Schema({
    link: { type: String, unique: true },
    title: String,
    formattedText: String, // AI එකෙන් හදපු text එක
    imageUrl: String,      // News එකේ ෆොටෝ එක
    publishedAt: { type: Date, default: Date.now }
});
const NewsHistory = mongoose.model("NewsHistory", newsHistorySchema);

// System Prompt එක (Strict WhatsApp Formatting & Bilingual Template)
const SYSTEM_PROMPT = `You are an expert AI & Cybersecurity technical writer. Your task is to format raw news into a highly engaging, strictly BILINGUAL WhatsApp message for the Syntiox community.

STRICT FORMATTING RULES:
1. NO LABELS: NEVER use labels like "English:", "Sinhala:", "Title:", or "Summary:". Just provide the text.
2. NO GENERIC MARKDOWN: NEVER use "###", "****", or HTML tags. Only use WhatsApp bold (*text*), italic (_text_), and code (\`text\`).
3. BILINGUAL PAIRS: Every English paragraph MUST be followed by its exact Sinhala translation.
4. SPACING: You MUST leave exactly ONE blank line between every English paragraph and its Sinhala translation for readability.
5. TITLE FORMAT: The main title MUST be on the first line inside backticks: \`📚 [Category]: [English Title]\`. The Sinhala translation of the title goes on the VERY NEXT line (without backticks).
6. FOOTER: The message MUST end with the exact footer provided below. The blockquote character "> " is mandatory for the last line.

TEMPLATE STRUCTURE (Follow this EXACTLY):

\`📚 [Category]: [Title in English]\`
[Title translation in Sinhala]

• [English Hook/Summary sentence]

• [Sinhala translation of the hook]

　 🛠️ How it Works / Core Concept (ක්‍රියාත්මක වන ආකාරය)

🔹 1. [Step 1 Heading English] ([Sinhala Heading]):
[Step 1 English explanation]

[Step 1 Sinhala explanation]

🔹 2. [Step 2 Heading English] ([Sinhala Heading]):
[Step 2 English explanation]

[Step 2 Sinhala explanation]

　 🔢 The Tech / Deep Dive (පිටුපස ඇති තාක්ෂණය)

[Detailed English technical explanation]

[Detailed Sinhala technical explanation]

　 ✨ The Final Result (ප්‍රතිඵලය)

🔹 [English result]

🔹 [Sinhala result]

　 💡 Conclusion (සාරාංශය):

[English conclusion]

[Sinhala conclusion]

*Unlocking the future of AI, Cybersecurity, and coding. syntiox: Where logic meets innovation, Building the next generation of tech*

> 𝙎𝙮𝙣𝙩𝙞𝙤𝙭 𝘾𝙤𝙢𝙢𝙪𝙣𝙞𝙩𝙮`;

// --- UTILS ---
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

function cleanText(text) {
    if (!text) return "";
    let cleaned = text.replace(/<[^>]*>?/gm, '');
    return cleaned.length > 1800 ? cleaned.substring(0, 1800) + "..." : cleaned;
}

// AI Generation Logic
async function generateSyntioxContent(newsItem, attempt = 0) {
    if (attempt >= GEMINI_KEYS.length) return null;
    try {
        const ai = new GoogleGenAI({ apiKey: GEMINI_KEYS[currentKeyIndex] });
        const response = await ai.models.generateContent({
            model: "gemini-3.1-flash-lite-preview",
            contents: `Format this news for Syntiox:\nTitle: ${newsItem.title}\nLink: ${newsItem.link}\nContent: ${newsItem.description}`,
            config: { systemInstruction: SYSTEM_PROMPT }
        });
        return response.text;
    } catch (error) {
        console.error(`⚠️ Gemini API Error (Key ${currentKeyIndex}):`, error.message);
        if (attempt < GEMINI_KEYS.length - 1) {
            currentKeyIndex = (currentKeyIndex + 1) % GEMINI_KEYS.length;
            return generateSyntioxContent(newsItem, attempt + 1);
        }
        return null;
    }
}

// ෆොටෝ එකත් එක්ක මැසේජ් එක යවන Function එක
async function sendNewsToJid(sock, jid, formattedText, imageUrl) {
    try {
        if (imageUrl) {
            // ෆොටෝ එකක් තියෙනවා නම් Caption එක විදිහට Text එක යවනවා
            await sock.sendMessage(jid, { image: { url: imageUrl }, caption: formattedText });
        } else {
            // ෆොටෝ එකක් නැත්නම් නිකම්ම Text එක යවනවා
            await sock.sendMessage(jid, { text: formattedText });
        }
    } catch (e) {
        console.error(`❌ Error sending to ${jid}:`, e.message);
    }
}

// --- CORE AUTOMATION (Background Loop) ---
async function initNewsAutomation(sock) {
    console.log("🚀 Syntiox News Automation Engine Started!");

    while (true) {
        for (const url of RSS_FEEDS) {
            try {
                const response = await fetch(url);
                const data = await response.json();

                if (data.status === "ok" && data.items.length > 0) {
                    const item = data.items[0];
                    const exists = await NewsHistory.findOne({ link: item.link });

                    if (!exists) {
                        console.log(`[📩] New News Found: ${item.title}`);

                        const formattedPost = await generateSyntioxContent({
                            title: item.title,
                            link: item.link,
                            description: cleanText(item.description || item.content)
                        });

                        if (formattedPost) {
                            // ෆොටෝ එක තියෙන තැන හොයාගන්නවා (Thumbnail හරි Enclosure හරි)
                            let imageLink = item.thumbnail || (item.enclosure && item.enclosure.link) || null;

                            // DB එකේ ඉන්න ඔක්කොම Targets ලා ගන්නවා
                            const targets = await NewsTarget.find({});

                            // හැමෝටම යවනවා
                            for (const target of targets) {
                                await sendNewsToJid(sock, target.jid, formattedPost, imageLink);
                                await sleep(1500); // පොඩි delay එකක්
                            }

                            // අලුත් පෝස්ට් එක ෆොටෝ එකත් එක්කම DB එකේ සේව් කරනවා (අලුත් ගෲප් වලට දෙන්න)
                            await new NewsHistory({
                                link: item.link,
                                title: item.title,
                                formattedText: formattedPost,
                                imageUrl: imageLink
                            }).save();

                            console.log(`✅ Published & Saved: ${item.title}`);
                        }
                    }
                }
            } catch (err) {
                console.error(`❌ News Error:`, err.message);
            }
            await sleep(5 * 60 * 1000); // විනාඩි 5ක Gap එක
        }
    }
}

// --- ADD NEW TARGET (අලුත් ගෲප් එකක් ඇඩ් කරපු ගමන් වෙන දේ) ---
async function addNewsTarget(sock, jid) {
    try {
        // 1. DB එකට JID එක ඇඩ් කරනවා
        await NewsTarget.findOneAndUpdate({ jid: jid }, { jid: jid }, { upsert: true });
        console.log(`✅ Target Added: ${jid}`);

        // 2. දැනට DB එකේ තියෙන අලුත්ම නිව්ස් 2ක් අරගෙන ඒ ගෲප් එකට එසැණින් යවනවා
        const recentNews = await NewsHistory.find({}).sort({ publishedAt: -1 }).limit(2);

        for (const news of recentNews) {
            await sendNewsToJid(sock, jid, news.formattedText, news.imageUrl);
            await sleep(2000);
        }

        return "✅ .";
    } catch (err) {
        console.error("❌:", err);
        return "❌.";
    }
}

async function getNewsTargetCount() {
    try {
        return await NewsTarget.countDocuments();
    } catch (err) {
        return 0;
    }
}

async function removeNewsTarget(jid) {
    try {
        const result = await NewsTarget.findOneAndDelete({ jid: jid });
        return !!result;
    } catch (err) {
        return false;
    }
}

module.exports = { initNewsAutomation, addNewsTarget, getNewsTargetCount, removeNewsTarget };
