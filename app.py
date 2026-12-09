import os
import uuid
import json
from flask import Flask, render_template, request, jsonify, send_from_directory
from werkzeug.utils import secure_filename
from flask_httpauth import HTTPBasicAuth
from modules import MessageStorage, ChatModule
from modules.admin import init_admin

app = Flask(__name__)
auth = HTTPBasicAuth()

UPLOAD_FOLDER = 'uploads'
if not os.path.exists(UPLOAD_FOLDER): os.makedirs(UPLOAD_FOLDER)
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.config['MAX_CONTENT_LENGTH'] = 50 * 1024 * 1024 

storage = MessageStorage(db_path="chat_history.db")
chat = ChatModule(storage)

SETTINGS_FILE = "settings.json"
def get_settings():
    if os.path.exists(SETTINGS_FILE):
        with open(SETTINGS_FILE, "r") as f: return json.load(f)
    return {"maintenance": False, "app_name": "Мой Чат"}

def save_settings(data):
    with open(SETTINGS_FILE, "w") as f: json.dump(data, f)

@auth.verify_password
def verify_password(username, password):
    if username == "admin" and password == "12345": return username
    return None

@app.route("/")
def index(): return render_template("index.html")

@app.route("/api/messages", methods=["GET"])
def get_messages():
    return jsonify(chat.get_history(request.args.get("room_id", "general"), 100))

@app.route("/api/messages", methods=["POST"])
def post_message():
    if get_settings().get("maintenance"):
        return jsonify({"error": "Чат на обслуживании"}), 503

    room_id = request.form.get("room_id", "general")
    username = request.form.get("username", "")
    message = request.form.get("message", "")
    
    file_url = None
    if 'file' in request.files:
        file = request.files['file']
        if file.filename != '':
            unique_name = f"{uuid.uuid4().hex}_{secure_filename(file.filename)}"
            filepath = os.path.join(app.config['UPLOAD_FOLDER'], unique_name)
            file.save(filepath)
            file_url = f"/uploads/{unique_name}"

    try:
        saved = chat.send_message(room_id, username, message, file_url)
        
        # --- БОТ-АВТООТВЕТЧИК ---
        # Он отвечает только в чате, где вы сами с собой (например, 'амир_амир')
        parts = room_id.split("_")
        if len(parts) == 2 and parts[0] == parts[1]:
            msg_lower = message.lower().strip()
            reply = None
            
            if msg_lower in ["привет", "прив", "ку", "здарова"]:
                reply = "Привет"
            elif msg_lower in ["как дела", "как дела?", "как ты", "как ты?"]:
                reply = "Нормально, у тебя как?"
            elif msg_lower in ["что делаешь", "что делаешь?", "чем занят", "чем занят?"]:
                reply = "Ничего, ты?"
            
            if reply:
                chat.send_message(room_id, "Бот", reply)
        # ------------------------

        return jsonify(saved), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 400
@app.route("/api/messages/<int:msg_id>", methods=["DELETE"])
def delete_single_message(msg_id):
    storage.delete_message(msg_id)
    return jsonify({"status": "deleted"})

@app.route("/api/messages", methods=["DELETE"])
def clear_messages():
    chat.clear_history(request.args.get("room_id", "general"))
    return jsonify({"status": "cleared"})

@app.route("/api/messages/<int:msg_id>/reaction", methods=["POST"])
def react_message(msg_id):
    data = request.get_json()
    storage.update_reaction(msg_id, data.get("reaction", ""))
    return jsonify({"status": "ok"})

@app.route("/api/rooms", methods=["GET"])
def get_rooms(): return jsonify(storage.get_user_rooms(request.args.get("username", "")))

@app.route("/api/rooms", methods=["POST"])
def create_room():
    data = request.get_json()
    storage.save_room(data.get("username"), data.get("room_id"), data.get("contact_name"))
    return jsonify({"status": "created"})

@app.route("/api/rooms", methods=["DELETE"])
def delete_room():
    data = request.get_json()
    storage.delete_room(data.get("username"), data.get("room_id"))
    return jsonify({"status": "deleted"})

@app.route('/uploads/<name>')
def download_file(name): return send_from_directory(app.config["UPLOAD_FOLDER"], name)

admin_blueprint = init_admin(storage, get_settings, save_settings)
@admin_blueprint.route('/')
@auth.login_required
def admin_index(): return render_template('admin.html')

admin_blueprint.add_url_rule('/admin', endpoint='admin_root', view_func=admin_index)
app.register_blueprint(admin_blueprint)

if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5000)