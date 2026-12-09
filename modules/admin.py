from flask import Blueprint, jsonify, request
from .storage import MessageStorage

admin_bp = Blueprint('admin', __name__, url_prefix='/admin')

def init_admin(storage: MessageStorage, get_settings, save_settings):
    @admin_bp.route('/api/stats')
    def stats():
        return jsonify(storage.get_stats_detailed())

    @admin_bp.route('/api/users')
    def users():
        return jsonify(storage.get_unique_users())

    @admin_bp.route('/api/messages')
    def messages():
        return jsonify(storage.get_history(room_id=None, limit=1000))

    @admin_bp.route('/api/message/<int:msg_id>', methods=['DELETE'])
    def delete_msg(msg_id):
        storage.delete_message(msg_id)
        return jsonify({"status": "deleted"})

    @admin_bp.route('/api/user/<username>', methods=['DELETE'])
    def delete_user(username):
        storage.delete_user_messages(username)
        return jsonify({"status": "deleted"})

    @admin_bp.route('/api/settings', methods=['GET', 'POST'])
    def settings():
        if request.method == 'GET':
            return jsonify(get_settings())
        data = request.get_json()
        save_settings(data)
        return jsonify({"status": "saved"})
    
    return admin_bp