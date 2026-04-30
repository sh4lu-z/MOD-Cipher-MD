const axios = require('axios');


// --- 🌐 COMMON HEADERS (Cloudflare පන්නන්න බ්‍රවුසර් එකක් වගේ රඟපාන්න) ---
const axiosConfig = {
    headers: {
        'accept': 'application/json, text/plain, */*',
        'accept-language': 'en-US,en;q=0.9',
        'cache-control': 'no-cache',
        'pragma': 'no-cache',
        'referer': 'https://www.tikwm.com/',
        'sec-ch-ua': '"Chromium";v="116", "Not)A;Brand";v="24", "Google Chrome";v="116"',
        'sec-ch-ua-mobile': '?0',
        'sec-ch-ua-platform': '"Windows"',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/116.0.0.0 Safari/537.36'
    }
};



/**
 * TikTok URL එකකින් වීඩියෝ විස්තර ලබාගැනීමට (Manual Forwarder & .tiktok command)
 */
async function getTikTokInfo(url) {
    try {
        const res = await axios.get(`https://www.tikwm.com/api/?url=${encodeURIComponent(url)}`, axiosConfig);
        const data = res.data?.data;
        if (!data) return null;

        return {
            videoUrl: data.play ? (data.play.startsWith('http') ? data.play : `https://www.tikwm.com${data.play}`) : null,
            cover: data.cover ? (data.cover.startsWith('http') ? data.cover : `https://www.tikwm.com${data.cover}`) : null,
            images: data.images || [],
            musicUrl: data.music ? (data.music.startsWith('http') ? data.music : `https://www.tikwm.com${data.music}`) : null,
            title: data.title || "",
            author: data.author?.nickname || data.author?.unique_id || "Unknown",
            views: data.play_count || 0,
            likes: data.digg_count || 0,
            shares: data.share_count || 0,
            comments: data.comment_count || 0
        };
    } catch (e) {
        console.error("TikTok Info Error:", e.message);
        return null;
    }
}



module.exports = { 
    getTikTokInfo 
};
