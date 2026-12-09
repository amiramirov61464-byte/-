let currentRoom = null;
let myUsername = localStorage.getItem("profile_name") || "Гость";
let allRooms = [];
let lastMessageId = 0;
let selectedFile = null;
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

function loadRooms() {
    if (myUsername === "Гость") return;
    fetch(`/api/rooms?username=${myUsername}`).then(res => res.json()).then(rooms => {
        allRooms = rooms; renderChatList();
    });
}

function renderChatList() {
    const chatList = document.getElementById("chat-list");
    chatList.innerHTML = "";
    allRooms.forEach(room => {
        const name = room.contact_name;
        const div = document.createElement("div");
        div.className = `chat-item ${currentRoom === room.room_id ? 'active' : ''}`;
        div.onclick = () => openChat(room.room_id, name);
        div.addEventListener("contextmenu", (e) => {
            e.preventDefault();
            contextMenuRoomId = room.room_id;
            const menu = document.getElementById("context-menu");
            menu.style.display = "block";
            menu.style.left = e.pageX + "px"; menu.style.top = e.pageY + "px";
        });
        div.innerHTML = `
            <div class="chat-avatar" style="background: #4a88f7">${name.charAt(0).toUpperCase()}</div>
            <div class="chat-info-preview"><div class="chat-title-preview">${name}</div></div>
        `;
        chatList.appendChild(div);
    });
}

document.addEventListener("click", () => {
    document.getElementById("context-menu").style.display = "none";
    document.getElementById("msg-context-menu").style.display = "none";
    document.getElementById("emoji-picker").style.display = "none";
});

function openDeleteConfirm() {
    document.getElementById("context-menu").style.display = "none";
    document.getElementById("delete-modal").style.display = "flex";
    setTimeout(() => document.getElementById("delete-modal").classList.add("show"), 10);
}

async function confirmDeleteChat() {
    if (!contextMenuRoomId) return;
    closeModal("delete-modal");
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
}

function openNewChat() {
    if (myUsername === "Гость") return showToast("Заполните профиль!");
    document.getElementById("new-chat-modal").style.display = "flex";
    setTimeout(() => document.getElementById("new-chat-modal").classList.add("show"), 10);
}

function closeModal(id) {
    const m = document.getElementById(id);
    m.classList.remove("show"); setTimeout(() => m.style.display = "none", 300);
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
    loadRooms(); openChat(roomId, target);
}

function openChat(roomId, title) {
    currentRoom = roomId;
    document.getElementById("empty-state").style.display = "none";
    document.getElementById("active-chat").style.display = "flex";
    document.getElementById("active-title").textContent = title;
    document.getElementById("active-avatar").textContent = title.charAt(0).toUpperCase();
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
    
    let fileHtml = msg.file_url ? `<div style="margin-top:5px;"><a href="${msg.file_url}" target="_blank" style="color:var(--accent);">📎 Файл</a></div>` : '';
    
    div.innerHTML = `
        <div class="msg-bubble">
            <div class="msg-header"><span class="msg-author">${msg.username}</span><span class="msg-time">${timeOnly}</span></div>
            ${msg.message ? `<div class="msg-text">${msg.message}</div>` : ''}
            ${fileHtml}
        </div>
    `;
    div.addEventListener("contextmenu", (e) => {
        e.preventDefault(); contextMsgData = msg;
        const menu = document.getElementById("msg-context-menu");
        menu.style.display = "flex"; menu.style.left = e.pageX + "px"; menu.style.top = e.pageY + "px";
    });
    document.getElementById("messages").appendChild(div);
}

document.getElementById("smile-btn").addEventListener("click", (e) => {
    e.stopPropagation();
    const picker = document.getElementById("emoji-picker");
    picker.style.display = picker.style.display === "none" ? "flex" : "none";
});

function addEmoji(emoji) {
    const input = document.getElementById("message");
    input.value += emoji;
    document.getElementById("emoji-picker").style.display = "none"; input.focus();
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

// ИСПРАВЛЕННЫЙ ОТПРАВЩИК
document.getElementById("message-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("message");
    const text = input.value.trim();
    if ((!text && !selectedFile) || !currentRoom) return;

    // Мгновенно очищаем поле, чтобы не было соблазна нажать еще раз
    input.value = ""; 
    const currentText = text;
    const currentFile = selectedFile;
    selectedFile = null;
    document.getElementById("file-preview").style.display = "none";
    document.getElementById("file-input").value = "";

    const formData = new FormData();
    formData.append("room_id", currentRoom);
    formData.append("username", myUsername);
    formData.append("message", currentText);
    if (currentFile) formData.append("file", currentFile);

    const res = await fetch("/api/messages", { method: "POST", body: formData });
    if (res.ok) {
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
}, 2000);

loadRooms();