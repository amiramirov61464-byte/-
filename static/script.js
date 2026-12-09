let currentRoom = null;
let myUsername = localStorage.getItem("profile_name") || "Гость";
let allRooms = [];
let lastMessageId = 0;
let activeTab = 'all';
let unreadRooms = JSON.parse(localStorage.getItem("unread_rooms") || "[]");
let contextMenuRoomId = null;
let contextMsgData = null;

function showToast(msg) {
    const c = document.getElementById("toast-container");
    const t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    c.appendChild(t);
    setTimeout(() => t.remove(), 3000);
}

function updateMyProfile() {
    document.getElementById("my-display-name").textContent = myUsername;
    document.getElementById("my-avatar").textContent = myUsername.charAt(0).toUpperCase();
}
updateMyProfile();

function openProfileModal() {
    document.getElementById("profile-modal").style.display = "flex";
    document.getElementById("profile-name").value = myUsername === "Гость" ? "" : myUsername;
    setTimeout(() => document.getElementById("profile-modal").classList.add("show"), 10);
}

function closeModal(id) {
    const m = document.getElementById(id);
    if (!m) return;
    m.classList.remove("show");
    setTimeout(() => m.style.display = "none", 300);
}

// --- ЗАКРЫТИЕ МЕНЮ ПРИ КЛИКЕ МИМО ---
document.addEventListener("click", (e) => {
    if (!e.target.closest('.context-menu')) {
        const m1 = document.getElementById("msg-context-menu");
        const m2 = document.getElementById("chat-context-menu");
        if (m1) m1.style.display = "none";
        if (m2) m2.style.display = "none";
    }
    if (!e.target.closest('.emoji-picker') && !e.target.closest('#smile-btn')) {
        const ep = document.getElementById("emoji-picker");
        if (ep) ep.style.display = "none";
    }
});

// --- ПОКАЗ МЕНЮ С ПРАВИЛЬНЫМИ КООРДИНАТАМИ ---
function showMenu(menuId, x, y) {
    const menu = document.getElementById(menuId);
    if (!menu) return;
    menu.style.display = "flex";
    
    // Сбрасываем координаты, чтобы правильно измерить размер
    menu.style.left = "0px";
    menu.style.top = "0px";
    
    const rect = menu.getBoundingClientRect();
    const winWidth = window.innerWidth;
    const winHeight = window.innerHeight;

    // Проверяем, чтобы меню не вылезло за границы экрана
    let finalX = x;
    if (x + rect.width > winWidth) finalX = winWidth - rect.width - 10;
    let finalY = y;
    if (y + rect.height > winHeight) finalY = winHeight - rect.height - 10;

    menu.style.left = finalX + "px";
    menu.style.top = finalY + "px";
}

function saveProfile() {
    const n = document.getElementById("profile-name").value.trim();
    if (n) {
        myUsername = n;
        localStorage.setItem("profile_name", n);
        updateMyProfile();
        loadRooms();
    }
    closeModal("profile-modal");
}

function switchTab(tab, el) {
    activeTab = tab;
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    el.classList.add('active');
    renderChatList();
}

function loadRooms() {
    if (myUsername === "Гость") return;
    fetch(`/api/rooms?username=${myUsername}`).then(res => res.json()).then(rooms => {
        allRooms = rooms;
        renderChatList();
    });
}

function renderChatList() {
    const chatList = document.getElementById("chat-list");
    chatList.innerHTML = "";
    
    let filtered = activeTab === 'new' ? allRooms.filter(r => unreadRooms.includes(r.room_id)) : allRooms;

    if (filtered.length === 0) {
        chatList.innerHTML = '<div style="text-align:center; padding:20px; color:var(--text-muted);">Нет чатов</div>';
        return;
    }

    filtered.forEach(room => {
        const name = room.contact_name;
        const div = document.createElement("div");
        div.className = `chat-item ${currentRoom === room.room_id ? 'active' : ''}`;
        div.onclick = () => openChat(room.room_id, name);
        
        div.oncontextmenu = function(e) {
            e.preventDefault();
            e.stopPropagation();
            contextMenuRoomId = room.room_id;
            showMenu("chat-context-menu", e.clientX, e.clientY);
            return false;
        };

        div.innerHTML = `
            <div class="chat-avatar">${name.charAt(0).toUpperCase()}</div>
            <div class="chat-info-preview"><div class="chat-title-preview">${name}</div></div>
        `;
        chatList.appendChild(div);
    });
}

function openNewChat() {
    if (myUsername === "Гость") return showToast("Заполните профиль!");
    document.getElementById("new-chat-modal").style.display = "flex";
    setTimeout(() => document.getElementById("new-chat-modal").classList.add("show"), 10);
}

async function confirmNewChat() {
    const target = document.getElementById("new-chat-input").value.trim();
    if (!target) return;
    closeModal("new-chat-modal");
    const roomId = [myUsername.toLowerCase(), target.toLowerCase()].sort().join("_");
    await fetch("/api/rooms", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: myUsername, room_id: roomId, contact_name: target })
    });
    loadRooms();
    openChat(roomId, target);
}

function openChat(roomId, title) {
    currentRoom = roomId;
    unreadRooms = unreadRooms.filter(id => id !== roomId);
    localStorage.setItem("unread_rooms", JSON.stringify(unreadRooms));
    
    document.getElementById("empty-state").style.display = "none";
    document.getElementById("active-chat").style.display = "flex";
    document.getElementById("active-title").textContent = title;
    document.getElementById("active-avatar").textContent = title.charAt(0).toUpperCase();
    renderChatList();
    loadHistory();
}

function loadHistory() {
    if (!currentRoom) return;
    fetch(`/api/messages?limit=100&room_id=${currentRoom}`).then(res => res.json()).then(messages => {
        const messagesEl = document.getElementById("messages");
        messagesEl.innerHTML = "";
        messages.forEach(renderMessage);
        lastMessageId = messages.length > 0 ? messages[messages.length - 1].id : 0;
        messagesEl.scrollTop = messagesEl.scrollHeight;
    });
}

function renderMessage(msg) {
    const isMine = msg.username.toLowerCase() === myUsername.toLowerCase();
    const timeOnly = msg.created_at.split(' ')[1].substring(0, 5);
    const div = document.createElement("div");
    div.className = `msg-row ${isMine ? 'mine' : 'theirs'}`;
    
    let fileHtml = msg.file_url ? `<div style="margin-top:5px;"><a href="${msg.file_url}" target="_blank" style="color:var(--accent);">📎 Скачать файл</a></div>` : '';
    let reactionHtml = msg.reaction ? `<div class="msg-reaction">${msg.reaction}</div>` : '';
    
    div.innerHTML = `
        <div class="msg-bubble">
            <div class="msg-header"><span class="msg-author">${msg.username}</span><span class="msg-time">${timeOnly}</span></div>
            ${msg.message ? `<div class="msg-text">${msg.message}</div>` : ''}
            ${fileHtml}
        </div>
        ${reactionHtml}
    `;

    div.oncontextmenu = function(e) {
        e.preventDefault();
        e.stopPropagation();
        contextMsgData = msg;
        showMenu("msg-context-menu", e.clientX, e.clientY);
        return false;
    };

    document.getElementById("messages").appendChild(div);
}

// --- ДЕЙСТВИЯ С СООБЩЕНИЯМИ ---
function replyMsg() {
    if (contextMsgData) {
        document.getElementById("message").value = `@${contextMsgData.username}: ${contextMsgData.message} `;
        document.getElementById("message").focus();
    }
    document.getElementById("msg-context-menu").style.display = "none";
}

function forwardMsg() {
    if (contextMsgData) {
        navigator.clipboard.writeText(contextMsgData.message);
        showToast("Текст скопирован для пересылки!");
    }
    document.getElementById("msg-context-menu").style.display = "none";
}

function copyMsg() {
    if (contextMsgData && contextMsgData.message) {
        navigator.clipboard.writeText(contextMsgData.message);
        showToast("Текст скопирован!");
    }
    document.getElementById("msg-context-menu").style.display = "none";
}

async function reactMsg(emoji) {
    if (contextMsgData) {
        await fetch(`/api/messages/${contextMsgData.id}/reaction`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reaction: emoji })
        });
        loadHistory();
    }
    document.getElementById("msg-context-menu").style.display = "none";
}

async function deleteMessage() {
    if (contextMsgData && confirm("Удалить это сообщение?")) {
        await fetch(`/api/messages/${contextMsgData.id}`, { method: "DELETE" });
        loadHistory();
        showToast("Сообщение удалено");
    }
    document.getElementById("msg-context-menu").style.display = "none";
}

// --- ДЕЙСТВИЯ С ЧАТАМИ ---
async function clearHistory() {
    if (contextMenuRoomId && confirm("Стереть всю переписку?")) {
        await fetch(`/api/messages?room_id=${contextMenuRoomId}`, { method: "DELETE" });
        if (currentRoom === contextMenuRoomId) loadHistory();
        showToast("Переписка стерта");
    }
    document.getElementById("chat-context-menu").style.display = "none";
}

async function deleteChat() {
    if (contextMenuRoomId && confirm("Удалить этот чат?")) {
        await fetch("/api/rooms", {
            method: "DELETE", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username: myUsername, room_id: contextMenuRoomId })
        });
        if (currentRoom === contextMenuRoomId) {
            currentRoom = null;
            document.getElementById("active-chat").style.display = "none";
            document.getElementById("empty-state").style.display = "flex";
        }
        loadRooms();
        showToast("Чат удален");
    }
    document.getElementById("chat-context-menu").style.display = "none";
}

// --- ЭМОДЗИ И ОТПРАВКА ---
document.getElementById("smile-btn").addEventListener("click", (e) => {
    e.stopPropagation();
    const picker = document.getElementById("emoji-picker");
    picker.style.display = picker.style.display === "none" ? "flex" : "none";
});

function addEmoji(emoji) {
    const input = document.getElementById("message");
    input.value += emoji;
    document.getElementById("emoji-picker").style.display = "none";
    input.focus();
}

document.getElementById("attach-btn").addEventListener("click", () => document.getElementById("file-input").click());
document.getElementById("file-input").addEventListener("change", (e) => {
    if (e.target.files.length > 0) {
        selectedFile = e.target.files[0];
        const prev = document.getElementById("file-preview");
        prev.style.display = "flex";
        prev.innerHTML = `<span>${selectedFile.name}</span><button class="remove-file" onclick="document.getElementById('file-input').value=''; this.parentElement.style.display='none'; selectedFile=null;">×</button>`;
    }
});

document.getElementById("message-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("message");
    const text = input.value.trim();
    if ((!text && !selectedFile) || !currentRoom) return;

    input.value = ""; 

    const formData = new FormData();
    formData.append("room_id", currentRoom);
    formData.append("username", myUsername);
    formData.append("message", text);
    if (selectedFile) formData.append("file", selectedFile);

    const res = await fetch("/api/messages", { method: "POST", body: formData });
    if (res.ok) {
        selectedFile = null;
        document.getElementById("file-preview").style.display = "none";
        document.getElementById("file-input").value = "";
        
        const saved = await res.json();
        renderMessage(saved);
        lastMessageId = saved.id; 
        
        const msgs = document.getElementById("messages");
        msgs.scrollTop = msgs.scrollHeight;
    }
});

setInterval(async () => {
    if (!currentRoom) return;
    const res = await fetch(`/api/messages?limit=100&room_id=${currentRoom}`);
    const messages = await res.json();
    const newOnes = messages.filter(m => m.id > lastMessageId);
    
    if (newOnes.length > 0) {
        newOnes.forEach(renderMessage);
        lastMessageId = newOnes[newOnes.length - 1].id;
        const msgs = document.getElementById("messages");
        msgs.scrollTop = msgs.scrollHeight;
    }
}, 3000);

loadRooms();