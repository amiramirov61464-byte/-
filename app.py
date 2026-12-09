import os
import uuid
import json
import time
from flask import Flask, render_template, request, jsonify, send_from_directory
from werkzeug.utils import secure_filename
from flask_httpauth import HTTPBasicAuth
from openai import OpenAI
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

# --- НАСТРОЙКА ИИ ---
client = OpenAI(base_url='http://localhost:11434/v1/', api_key='ollama')

def get_ai_response(user_message):
    try:
        response = client.chat.completions.create(
            model="qwen2:0.5b",
            messages=[
                {"role": "system", "content": "не предлогай помощь, отвечай на вопросы и задавай встречные."},
                {"role": "user", "content": "ты человек, тебя зовут реналь, я твой друг амир. не предлогай помощь!"}
            ],
            temperature=0.8,
            max_tokens=30,
            stream=False
        )
        return response.choices[0].message.content
    except Exception as e:
        print(f"Ошибка ИИ: {e}")
        return "Связь пропала."

# --- НАСТРОЙКИ ---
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

@app.route("/api/settings", methods=["GET"])
def api_settings(): return jsonify(get_settings())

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
    file_name = None
    file_type = None
    if 'file' in request.files:
        file = request.files['file']
        if file.filename != '':
            unique_name = f"{uuid.uuid4().hex}_{secure_filename(file.filename)}"
            filepath = os.path.join(app.config['UPLOAD_FOLDER'], unique_name)
            file.save(filepath)
            file_url = f"/uploads/{unique_name}"
            file_name = file.filename
            if file.content_type.startswith('image/'): file_type = 'image'
            elif file.content_type.startswith('audio/'): file_type = 'audio'
            else: file_type = 'file'

    try:
        saved = chat.send_message(room_id, username, message, file_url, file_name, file_type)
        
        if ("ии" in room_id.lower() or "ai" in room_id.lower()) and username != "реналь":
            time.sleep(1)
            ai_text = get_ai_response(message)
            if ai_text:
                chat.send_message(room_id, "реналь", ai_text)
                
        return jsonify(saved), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route("/api/messages", methods=["DELETE"])
def clear_messages():
    chat.clear_history(request.args.get("room_id", "general"))
    return jsonify({"status": "cleared"})

@app.route("/api/stats")
def stats():
    return jsonify(chat.get_stats(request.args.get("room_id", "general")))

@app.route('/uploads/<name>')
def download_file(name): return send_from_directory(app.config["UPLOAD_FOLDER"], name)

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

@app.route("/api/messages/<int:msg_id>/reaction", methods=["POST"])
def react_message(msg_id):
    data = request.get_json()
    storage.update_reaction(msg_id, data.get("reaction", ""))
    return jsonify({"status": "ok"})

admin_blueprint = init_admin(storage, get_settings, save_settings)
@admin_blueprint.route('/')
@auth.login_required
def admin_index(): return render_template('admin.html')

admin_blueprint.add_url_rule('/admin', endpoint='admin_root', view_func=admin_index)
app.register_blueprint(admin_blueprint)

if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5000)