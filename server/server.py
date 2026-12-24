#!/usr/bin/env python3
"""竞速联机服务器端原型（第一版最小版）— 纯标准库，零依赖。

协议：TCP + 每行一条 JSON（newline-delimited JSON），Kivy/pygame 都能直接接。
功能：注册/登录（昵称+密码，PBKDF2 哈希）、匹配队列（等真人超时 -> AI 补位信号）、
      房间内位置转发、完赛积分结算、排行榜。数据存 SQLite。

用法：python3 server.py [--port 7777] [--match-wait 15] [--db game.db]
"""
import argparse, hashlib, json, os, secrets, socket, sqlite3, threading, time, uuid

def hash_pw(pw, salt=None):
    salt = salt or secrets.token_hex(16)
    h = hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt), 100_000).hex()
    return salt, h

class DB:
    def __init__(self, path):
        self.lock = threading.Lock()
        self.conn = sqlite3.connect(path, check_same_thread=False)
        self.conn.execute("""CREATE TABLE IF NOT EXISTS users(
            name TEXT PRIMARY KEY, salt TEXT, pw TEXT,
            score INTEGER DEFAULT 1000, wins INTEGER DEFAULT 0, races INTEGER DEFAULT 0)""")
        self.conn.commit()
    def register(self, name, pw):
        salt, h = hash_pw(pw)
        with self.lock:
            try:
                self.conn.execute("INSERT INTO users(name,salt,pw) VALUES(?,?,?)", (name, salt, h))
                self.conn.commit(); return True
            except sqlite3.IntegrityError:
                return False
    def login(self, name, pw):
        with self.lock:
            row = self.conn.execute("SELECT salt,pw FROM users WHERE name=?", (name,)).fetchone()
        if not row: return False
        return secrets.compare_digest(hash_pw(pw, row[0])[1], row[1])
    def add_result(self, name, delta, won):
        with self.lock:
            self.conn.execute("UPDATE users SET score=score+?, wins=wins+?, races=races+1 WHERE name=?",
                              (delta, 1 if won else 0, name)); self.conn.commit()
    def leaderboard(self, limit=20):
        with self.lock:
            rows = self.conn.execute(
                "SELECT name,score,wins,races FROM users ORDER BY score DESC LIMIT ?", (limit,)).fetchall()
        return [{"name": r[0], "score": r[1], "wins": r[2], "races": r[3]} for r in rows]

class Client:
    def __init__(self, conn, addr, server):
        self.conn, self.addr, self.server = conn, addr, server
        self.name = None; self.room = None; self.send_lock = threading.Lock()
    def send(self, obj):
        try:
            with self.send_lock:
                self.conn.sendall((json.dumps(obj, ensure_ascii=False) + "\n").encode())
        except OSError:
            pass
    def run(self):
        buf = b""
        try:
            while True:
                data = self.conn.recv(65536)
                if not data: break
                buf += data
                while b"\n" in buf:
                    line, buf = buf.split(b"\n", 1)
                    if line.strip():
                        self.handle(json.loads(line.decode()))
        except (OSError, ValueError):
            pass
        finally:
            self.server.on_disconnect(self)
            try: self.conn.close()
            except OSError: pass
    def handle(self, msg):
        t = msg.get("type"); s = self.server
        if t == "register":
            ok = s.db.register(msg["name"], msg["password"])
            self.send({"type": "register_result", "ok": ok,
                       "error": None if ok else "昵称已被占用"})
            if ok: self.name = msg["name"]
        elif t == "login":
            ok = s.db.login(msg["name"], msg["password"])
            self.send({"type": "login_result", "ok": ok,
                       "error": None if ok else "昵称或密码不对"})
            if ok: self.name = msg["name"]
        elif t == "leaderboard":
            self.send({"type": "leaderboard", "rows": s.db.leaderboard()})
        elif t == "match" and self.name:
            s.enqueue(self)
        elif t == "cancel_match":
            s.dequeue(self)
        elif t == "pos" and self.room:  # 位置转发给同房对手
            for peer in list(self.room):
                if peer is not self:
                    peer.send({"type": "peer_pos", "name": self.name,
                               "x": msg.get("x"), "y": msg.get("y"),
                               "angle": msg.get("angle"), "speed": msg.get("speed"),
                               "progress": msg.get("progress")})
        elif t == "finish" and self.name:
            s.on_finish(self, bool(msg.get("won")), bool(msg.get("vs_ai")))

class Server:
    def __init__(self, port, match_wait, db_path):
        self.port, self.match_wait, self.db = port, match_wait, DB(db_path)
        self.queue = []; self.lock = threading.Lock()
    def enqueue(self, client):
        with self.lock:
            if client in self.queue: return
            self.queue.append(client)
            if len(self.queue) >= 2:
                a, b = self.queue.pop(0), self.queue.pop(0)
                room = [a, b]; a.room = b.room = room
                a.send({"type": "matched", "opponent": b.name, "vs_ai": False})
                b.send({"type": "matched", "opponent": a.name, "vs_ai": False})
                return
        client.send({"type": "waiting", "wait_seconds": self.match_wait})
        threading.Thread(target=self._ai_fill, args=(client,), daemon=True).start()
    def _ai_fill(self, client):
        time.sleep(self.match_wait)
        with self.lock:
            if client not in self.queue: return  # 已匹配到真人或已取消
            self.queue.remove(client)
        client.room = [client]
        client.send({"type": "matched", "opponent": "AI", "vs_ai": True})
    def dequeue(self, client):
        with self.lock:
            if client in self.queue: self.queue.remove(client)
    def on_finish(self, client, won, vs_ai):
        delta = (10 if vs_ai else 25) if won else (-5 if vs_ai else -15)
        self.db.add_result(client.name, delta, won)
        client.room = None
        client.send({"type": "settled", "delta": delta,
                     "leaderboard": self.db.leaderboard()})
    def on_disconnect(self, client):
        self.dequeue(client)
        if client.room:
            for peer in list(client.room):
                if peer is not client:
                    peer.send({"type": "peer_left", "name": client.name})
                    peer.room = None
            client.room = None
    def serve(self):
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.bind(("0.0.0.0", self.port)); sock.listen(128)
        print(f"racing server listening on :{self.port} match_wait={self.match_wait}s", flush=True)
        while True:
            conn, addr = sock.accept()
            threading.Thread(target=Client(conn, addr, self).run, daemon=True).start()

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=7777)
    ap.add_argument("--match-wait", type=float, default=15)
    ap.add_argument("--db", default=os.path.join(os.path.dirname(__file__), "game.db"))
    a = ap.parse_args()
    Server(a.port, a.match_wait, a.db).serve()
