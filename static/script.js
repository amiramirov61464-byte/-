const messagesEl = document.getElementById("messages");
const form = document.getElementById("message-form");
const usernameEl = document.getElementById("username");
const messageEl = document.getElementById("message");
const statsEl = document.getElementById("stats");
const clearBtn = document.getElementById("clear-btn");
const themeToggle = document.getElementById("theme-toggle");
const sunIcon = document.querySelector(".sun-icon");
const moonIcon = document.querySelector(".moon-icon");
const attachBtn = document.getElementById("attach-btn");
const fileInput = document.getElementById("file-input");
const filePreview = document.getElementById("file-preview");
const stickerBtn = document.getElementById("sticker-btn");
const stickerModal = document.getElementById("sticker-modal");
const stickerPreview = document.getElementById("sticker-preview");
const recordBtn = document.getElementById("record-btn");
const micIcon = recordBtn.querySelector(".mic-icon");
const stopIcon = recordBtn.querySelector(".stop-icon");
const contextMenu = document.getElementById("context-menu");
const replyBanner = document.getElementById("reply-banner");
const replyAuthor = document.getElementById("reply-author");
const replyText = document.getElementById("reply-text");
const cancelReply = document.getElementById("cancel-reply");

let lastMessageId = 0;
let myUsername = localStorage.getItem("chat_username") || "";
let selectedFile = null;
let selectedSticker = null;
let replyToMsg = null;
let currentContextMsg = null;

let mediaRecorder;
let audioChunks = [];
let isRecording = false;

if (myUsername) usernameEl.value = myUsername;

const currentTheme = localStorage.getItem("theme") || "light";
document.documentElement.setAttribute("data-theme", currentTheme);
updateThemeIcons(currentTheme);

themeToggle.addEventListener("click", () => {
    const theme = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("theme", theme);
    updateThemeIcons(theme);
});

function updateThemeIcons(theme) {
    if (theme === "dark") { sunIcon.style.display = "block"; moonIcon.style.display = "none"; }
    else { sunIcon.style.display = "none"; moonIcon.style.display = "block"; }
}

const sendSound = new Audio("https://assets.mixkit.co/active_storage/sfx/2358/2358-preview.mp3");
sendSound.volume = 0.4;

function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
}

function scrollToBottom() {
    messagesEl.scrollTo({ top: messagesEl.scrollHeight, behavior: "smooth" });
}

function renderMessage(msg) {
    const isMine = msg.username.toLowerCase() === myUsername.toLowerCase() && myUsername !== "";
    const timeOnly = msg.created_at.split(' ')[1].substring(0, 5);
    
    const div = document.createElement("div");
    div.className = `msg-row ${isMine ? 'mine' : 'theirs'}`;
    div.dataset.id = msg.id;
    div.dataset.username = msg.username;
    div.dataset.message = msg.message || "";
    
    let replyHtml = '';
    if (msg.reply_to) {
        replyHtml = `<div class="msg-reply"><div class="msg-reply-border"></div><div class="msg-reply-content">${escapeHtml(msg.reply_to)}</div></div>`;
    }
    
    let fileHtml = '';
    if (msg.file_url) {
        if (msg.file_type === 'image') {
            fileHtml = `<div class="msg-file msg-image"><a href="${msg.file_url}" target="_blank"><img src="${msg.file_url}" alt="Фото"></a></div>`;
        } else if (msg.file_type === 'audio') {
            fileHtml = `<div class="msg-file msg-audio"><audio controls src="${msg.file_url}"></audio></div>`;
        } else {
            fileHtml = `<a href="${msg.file_url}" target="_blank" class="msg-file msg-doc"><svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"/></svg><span>${escapeHtml(msg.file_name)}</span></a>`;
        }
    }
    
    let stickerHtml = msg.sticker ? `<div class="msg-sticker"><img src="${msg.sticker}" alt="sticker"></div>` : '';
    let reactionHtml = msg.reaction ? `<div class="msg-reaction">${msg.reaction}</div>` : '';
    
    div.innerHTML = `
        <div class="msg-avatar">${escapeHtml(msg.username.charAt(0).toUpperCase())}</div>
        <div class="msg-bubble-container">
            <div class="msg-bubble">
                <div class="msg-header">
                    <span class="msg-author">${escapeHtml(msg.username)}</span>
                    <span class="msg-time">${timeOnly}</span>
                </div>
                ${replyHtml}
                ${msg.message ? `<div class="msg-text">${escapeHtml(msg.message)}</div>` : ''}
                ${fileHtml}
                ${stickerHtml}
            </div>
            ${reactionHtml}
        </div>
        <button class="msg-reply-btn" title="Ответить">↪</button>
    `;
    messagesEl.appendChild(div);
}

async function loadHistory() {
    const res = await fetch("/api/messages?limit=100");
    const messages = await res.json();
    messagesEl.innerHTML = "";
    if (messages.length === 0) {
        messagesEl.innerHTML = '<div class="empty">Здесь пока пусто. Напишите первое сообщение!</div>';
        return;
    }
    messages.forEach(renderMessage);
    lastMessageId = messages[messages.length - 1]?.id || 0;
    scrollToBottom();
}

async function updateStats() {
    const res = await fetch("/api/stats");
    const data = await res.json();
    statsEl.textContent = data.total_messages;
}

messagesEl.addEventListener("click", async (e) => {
    const replyBtn = e.target.closest(".msg-reply-btn");
    if (replyBtn) {
        const row = replyBtn.closest(".msg-row");
        setupReply(row.dataset.username, row.dataset.message);
        return;
    }
});

messagesEl.addEventListener("contextmenu", (e) => {
    const row = e.target.closest(".msg-row");
    if (!row) return;
    e.preventDefault();
    
    currentContextMsg = {
        id: row.dataset.id,
        username: row.dataset.username,
        message: row.dataset.message
    };
    
    const menuWidth = 180;
    const menuHeight = 200;
    let x = e.pageX;
    let y = e.pageY;
    
    if (x + menuWidth > window.innerWidth) x -= menuWidth;
    if (y + menuHeight > window.innerHeight) y -= menuHeight;
    
    contextMenu.style.display = "flex";
    contextMenu.style.left = `${x}px`;
    contextMenu.style.top = `${y}px`;
});

document.addEventListener("click", (e) => {
    if (!contextMenu.contains(e.target)) {
        contextMenu.style.display = "none";
    }
});

contextMenu.addEventListener("click", async (e) => {
    const action = e.target.closest(".ctx-item")?.dataset.action;
    const reaction = e.target.closest("[data-reaction]")?.dataset.reaction;
    
    if (reaction && currentContextMsg) {
        await fetch(`/api/messages/${currentContextMsg.id}/reaction`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reaction })
        });
        loadHistory();
    } else if (action === "reply" && currentContextMsg) {
        setupReply(currentContextMsg.username, currentContextMsg.message);
    } else if (action === "copy" && currentContextMsg) {
        navigator.clipboard.writeText(currentContextMsg.message);
        alert("Текст скопирован!");
    } else if (action === "save" && currentContextMsg) {
        let saved = JSON.parse(localStorage.getItem("favorites") || "[]");
        saved.push(currentContextMsg);
        localStorage.setItem("favorites", JSON.stringify(saved));
        alert("Добавлено в избранное!");
    } else if (action === "forward" && currentContextMsg) {
        alert("Пересылка в разработке (можно скопировать текст)");
    }
    contextMenu.style.display = "none";
});

function setupReply(username, text) {
    replyToMsg = `${username}: ${text}`;
    replyBanner.style.display = "flex";
    replyAuthor.textContent = username;
    replyText.textContent = text;
    messageEl.focus();
}

cancelReply.addEventListener("click", () => {
    replyToMsg = null;
    replyBanner.style.display = "none";
});

attachBtn.addEventListener("click", () => fileInput.click());

fileInput.addEventListener("change", () => {
    if (fileInput.files.length > 0) {
        selectedFile = fileInput.files[0];
        filePreview.style.display = "flex";
        filePreview.innerHTML = `<span>${escapeHtml(selectedFile.name)}</span><button type="button" class="remove-file" id="remove-file">×</button>`;
        document.getElementById("remove-file").addEventListener("click", (e) => {
            e.preventDefault(); selectedFile = null; fileInput.value = ""; filePreview.style.display = "none";
        });
    }
});

stickerBtn.addEventListener("click", () => {
    stickerModal.style.display = stickerModal.style.display === "none" ? "block" : "none";
});

document.querySelectorAll(".sticker-item").forEach(img => {
    img.addEventListener("click", () => {
        selectedSticker = img.src;
        stickerPreview.style.display = "flex";
        stickerPreview.innerHTML = `<img src="${selectedSticker}" width="40"><button type="button" class="remove-file" id="remove-sticker">×</button>`;
        stickerModal.style.display = "none";
        document.getElementById("remove-sticker").addEventListener("click", (e) => {
            e.preventDefault(); selectedSticker = null; stickerPreview.style.display = "none";
        });
    });
});

recordBtn.addEventListener("click", async () => {
    if (!isRecording) {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            mediaRecorder = new MediaRecorder(stream);
            audioChunks = [];
            mediaRecorder.ondataavailable = event => audioChunks.push(event.data);
            mediaRecorder.onstop = () => {
                const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
                selectedFile = new File([audioBlob], "voice.webm", { type: 'audio/webm' });
                filePreview.style.display = "flex";
                filePreview.innerHTML = `<span>🎤 Голосовое сообщение</span><button type="button" class="remove-file" id="remove-voice">×</button>`;
                document.getElementById("remove-voice").addEventListener("click", (e) => {
                    e.preventDefault(); selectedFile = null; filePreview.style.display = "none";
                });
                stream.getTracks().forEach(track => track.stop());
                micIcon.style.display = "block"; stopIcon.style.display = "none";
            };
            mediaRecorder.start(); isRecording = true;
            micIcon.style.display = "none"; stopIcon.style.display = "block";
        } catch (err) { alert("Не удалось получить доступ к микрофону."); }
    } else {
        mediaRecorder.stop(); isRecording = false;
    }
});

form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = usernameEl.value.trim();
    const message = messageEl.value.trim();
    if (!username || (!message && !selectedFile && !selectedSticker)) return;

    myUsername = username;
    localStorage.setItem("chat_username", myUsername);

    const formData = new FormData();
    formData.append("username", username);
    formData.append("message", message);
    if (selectedFile) formData.append("file", selectedFile);
    if (selectedSticker) formData.append("sticker", selectedSticker);
    if (replyToMsg) formData.append("reply_to", replyToMsg);

    const res = await fetch("/api/messages", { method: "POST", body: formData });

    if (res.ok) {
        const saved = await res.json();
        const empty = messagesEl.querySelector(".empty");
        if (empty) empty.remove();
        renderMessage(saved);
        scrollToBottom();
        lastMessageId = saved.id;
        messageEl.value = "";
        selectedFile = null; selectedSticker = null; replyToMsg = null;
        fileInput.value = ""; filePreview.style.display = "none"; stickerPreview.style.display = "none";
        replyBanner.style.display = "none";
        updateStats();
        sendSound.play().catch(() => {});
    } else {
        const err = await res.json();
        alert("Ошибка: " + err.error);
    }
});

clearBtn.addEventListener("click", async () => {
    if (!confirm("Очистить всю историю сообщений?")) return;
    await fetch("/api/messages", { method: "DELETE" });
    loadHistory(); updateStats();
});

async function pollNewMessages() {
    const res = await fetch("/api/messages?limit=100");
    const messages = await res.json();
    const newOnes = messages.filter(m => m.id > lastMessageId);
    if (newOnes.length > 0) {
        const empty = messagesEl.querySelector(".empty");
        if (empty) empty.remove();
        newOnes.forEach(renderMessage);
        lastMessageId = newOnes[newOnes.length - 1].id;
        scrollToBottom(); updateStats();
        sendSound.play().catch(() => {});
    }
}

function createSnowflakes() {
    const snowflake = document.createElement("div");
    snowflake.classList.add("snowflake");
    const size = Math.random() * 4 + 2 + "px";
    snowflake.style.width = size; snowflake.style.height = size;
    snowflake.style.left = Math.random() * 100 + "vw";
    snowflake.style.animationDuration = Math.random() * 3 + 2 + "s";
    snowflake.style.opacity = Math.random() * 0.5 + 0.3;
    document.body.appendChild(snowflake);
    setTimeout(() => snowflake.remove(), 5000);
}

if (!localStorage.getItem("snow_disabled")) setInterval(createSnowflakes, 100);

loadHistory().then(updateStats);
setInterval(pollNewMessages, 3000);