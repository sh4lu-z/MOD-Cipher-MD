# 💠 Syntiox MOD-Cipher-MD 💠

![Banner](https://i.ibb.co/Fqkx25c5/balloon-Minimalist-Desktop-Wallpaper-1.png)

A high-performance, multi-functional WhatsApp automation bot designed for content creators, news publishers, and e-commerce managers. Powered by **Node.js**, **Baileys**, and **Google Gemini AI**.

---

## 🌟 Key Features

### 📰 AI-Powered News Automation
Automatically scrapes high-authority tech and cybersecurity RSS feeds, uses **Gemini 1.5 Flash** to rewrite content into professional, bilingual (English & Sinhala) WhatsApp messages, and publishes them to your target groups/channels.

### 🎥 Intelligent TikTok Forwarding
Detects TikTok links in real-time, downloads the video (watermark-free), cleans the captions (removes hashtags), and forwards it directly to your configured WhatsApp Channel.

### 📦 Telegram-to-WhatsApp APK Bridge
Monitors dedicated Telegram channels for the latest APK updates, downloads them, and instantly forwards them to your WhatsApp communities. Includes version tracking to avoid duplicates.

### 🛒 Smart Order Management System
An advanced "Smart Filter" that detects order requests, provides interactive menus for customers to confirm orders, handles payment receipt uploads, and provides an Admin Panel for one-click approval or rejection.

### 📊 Channel Intelligence
Fetch detailed metadata (IDs, Subscriber counts, Names) from any WhatsApp Channel using simple invite links.

---

## 🛠️ Technology Stack

- **Runtime:** Node.js
- **API:** [Sandes-Baileys-V2](https://github.com/sandesissu7-collab/sandes-baileys-v02) (WhatsApp Web API)
- **AI Engine:** Google Gemini AI (Generative Content API)
- **Database:** MongoDB (Session Persistence & History Tracking)
- **Automation:** Node-Cron & Asynchronous Background Loops

---

## 🚀 Quick Start Guide

### 1️⃣ Prerequisites
- **Node.js** (v18 or higher)
- **MongoDB** (Atlas or Local instance)
- **Gemini API Key** (Get it from [Google AI Studio](https://aistudio.google.com/))

### 2️⃣ Installation
```bash
git clone https://github.com/sh4lu-z/MOD-Cipher-MD.git
cd MOD-Cipher-MD
npm install
```

### 3️⃣ Configuration
Create a `.env` file in the root directory and add the following variables:

| Variable | Description |
| :--- | :--- |
| `MONGODB_URL` | Your MongoDB connection string |
| `SESSION_ID` | A unique name for your session (e.g., `Syntiox-Main`) |
| `PAIRING_NUMBER` | Your WhatsApp number (e.g., `94712345678`) |
| `GEMINI_API_KEYS` | Your Gemini API keys (comma-separated for rotation) |
| `ADMIN_NUMBER` | WhatsApp JID of the bot administrator |
| `TELEGRAM_API_ID` | Your Telegram API ID |
| `TELEGRAM_API_HASH` | Your Telegram API Hash |
| `TELEGRAM_SESSION_STRING` | Your Telegram session string |
| `TELEGRAM_CHANNEL_ID` | ID of the source Telegram channel |

### 4️⃣ Execution
```bash
npm start
```
*Follow the instructions in the terminal to link your WhatsApp account via QR code or Pairing Code.*

---

## ⌨️ Command Reference

| Command | Usage | Description |
| :--- | :--- | :--- |
| `/addnews` | `/addnews [JID]` | Adds a group/channel to news automation |
| `/setup` | `/setup [Channel_JID]` | Locks a channel for manual TikTok forwarding |
| `/chinfo` | `/chinfo [Link]` | Fetches metadata for a WhatsApp Channel |
| `/setapk` | `/setapk` | Enables APK updates for the current group |
| `/delapk` | `/delapk` | Disables APK updates for the current group |
| `/status` | `/status` | Displays bot performance and target stats |
| `/jid` | `/jid` | Retrieves current Chat and Sender JIDs |
| `/delct` | `/delct [JID]` | Removes all active setups for a specific JID |

---

## 🐳 Docker Deployment

Run the bot in a containerized environment:

1. **Build the Image:**
   ```bash
   docker build -t syntiox-bot .
   ```
2. **Run the Container:**
   ```bash
   docker run -it --env-file .env syntiox-bot
   ```

---

## 📄 License & Credits

- **Developer:** [Syntiox Team](https://github.com/sh4lu-z)
- **License:** ISC
- **Powered by:** Baileys & Google Gemini

---
<p align="center">
  <i>Unlocking the future of AI, Cybersecurity, and coding. Syntiox: Where logic meets innovation.</i>
</p>
