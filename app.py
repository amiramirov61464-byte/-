import os
import uuid
from flask import Flask, render_template, request, jsonify, send_from_directory
from werkzeug.utils import secure_filename
from modules import MessageStorage, ChatModule

app = Flask(__name__)

UPLOAD_FOLDER = 'uploads'
if not os.path.exists(UPLOAD_FOLDER):
    os.makedirs(UPLOAD_FOLDER)

app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.config['MAX_CONTENT_LENGTH'] = 50 * 1024 * 1024 

storage = MessageStorage(db_path="chat_history.db")
chat = ChatModule(storage)


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/messages", methods=["GET"])
def get_messages():
    try:
        limit = int(request.args.get("limit", 50))
    except ValueError:
        limit = 50
    return jsonify(chat.get_history(limit=limit))


@app.route("/api/messages", methods=["POST"])
def post_message():
    username = request.form.get("username", "")
    message = request.form.get("message", "")
    sticker = request.form.get("sticker", "")
    reply_to = request.form.get("reply_to", "")
    
    file_url = None
    file_name = None
    file_type = None

    if 'file' in request.files:
        file = request.files['file']
        if file.filename != '':
            original_name = file.filename
            safe_name = secure_filename(file.filename)
            unique_name = f"{uuid.uuid4().hex}_{safe_name}"
            
            filepath = os.path.join(app.config['UPLOAD_FOLDER'], unique_name)
            file.save(filepath)
            
            file_url = f"/uploads/{unique_name}"
            file_name = original_name
            
            if file.content_type.startswith('image/'): file_type = 'image'
            elif file.content_type.startswith('audio/'): file_type = 'audio'
            else: file_type = 'file'

    try:
        saved = chat.send_message(
            username=username, message=message, file_url=file_url,
            file_name=file_name, file_type=file_type, sticker=sticker, reply_to=reply_to
        )
        return jsonify(saved), 201
    except ValueError as e:
        return jsonify({"error": str(e)}), 400


@app.route("/api/messages/<int:msg_id>/reaction", methods=["POST"])
def react_message(msg_id):
    data = request.get_json()
    reaction = data.get("reaction", "")
    storage.update_reaction(msg_id, reaction)
    return jsonify({"status": "ok"})


@app.route("/api/messages", methods=["DELETE"])
def clear_messages():
    chat.clear_history()
    return jsonify({"status": "cleared"})


@app.route("/api/stats")
def stats():
    return jsonify(chat.get_stats())


@app.route('/uploads/<name>')
def download_file(name):
    return send_from_directory(app.config["UPLOAD_FOLDER"], name)


if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5000)