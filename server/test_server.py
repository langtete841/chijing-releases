#!/usr/bin/env python3
"""本地自测：注册/登录、真人匹配、位置转发、结算排行榜、AI 补位。"""
import json, socket, subprocess, sys, time, os, tempfile

PORT = 17777
def client():
    s = socket.create_connection(("127.0.0.1", PORT)); s.settimeout(5)
    return s, s.makefile("rb")
def send(s, obj): s.sendall((json.dumps(obj) + "\n").encode())
def recv(f): return json.loads(f.readline().decode())

db = os.path.join(tempfile.mkdtemp(), "t.db")
proc = subprocess.Popen([sys.executable, os.path.join(os.path.dirname(__file__), "server.py"),
                         "--port", str(PORT), "--match-wait", "1", "--db", db],
                        stdout=subprocess.PIPE, text=True)
try:
    time.sleep(0.5)
    a, fa = client(); b, fb = client()
    send(a, {"type": "register", "name": "Eric", "password": "pw123456"})
    assert recv(fa)["ok"], "register Eric"
    send(b, {"type": "register", "name": "对手", "password": "pw123456"})
    assert recv(fb)["ok"], "register 对手"
    # 重复注册应失败、错密码登录应失败
    c, fc = client()
    send(c, {"type": "register", "name": "Eric", "password": "x"})
    assert not recv(fc)["ok"], "dup register rejected"
    send(c, {"type": "login", "name": "Eric", "password": "wrong"})
    assert not recv(fc)["ok"], "wrong pw rejected"
    # 真人匹配
    send(a, {"type": "match"}); assert recv(fa)["type"] == "waiting"
    send(b, {"type": "match"})
    ma, mb = recv(fa), recv(fb)
    assert ma["opponent"] == "对手" and mb["opponent"] == "Eric" and not ma["vs_ai"], (ma, mb)
    # 位置转发
    send(a, {"type": "pos", "x": 1.5, "y": 2.5, "angle": 90, "speed": 242, "progress": 0.3})
    p = recv(fb); assert p["type"] == "peer_pos" and p["speed"] == 242, p
    # 结算 + 排行榜
    send(a, {"type": "finish", "won": True, "vs_ai": False})
    st = recv(fa); assert st["delta"] == 25 and st["leaderboard"][0]["name"] == "Eric", st
    # AI 补位（等 1 秒超时）
    send(c, {"type": "login", "name": "Eric", "password": "pw123456"}); assert recv(fc)["ok"]
    send(c, {"type": "match"}); assert recv(fc)["type"] == "waiting"
    m = recv(fc); assert m["vs_ai"] and m["opponent"] == "AI", m
    print("ALL TESTS PASSED: 注册/登录/真人匹配/位置转发/结算排行榜/AI补位")
finally:
    proc.terminate()
