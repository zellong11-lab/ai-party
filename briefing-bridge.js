/* ============================================================
   방진입게임 → 브리핑룸 진행 중계 (선택 기능)
   - 게임 링크에 ?room=방코드 가 붙어 있거나 config.js 의 briefing.room 이 있으면 켜져요.
   - 문이 열릴 때마다 브리핑룸 "진행판"과 대화창에 중계돼요.
   - 게임 진행·최종 장소 봉인에는 전혀 관여하지 않아요. 실패해도 게임은 그대로 돌아가요.
   - ?test / ?admin 으로 연 시험 플레이는 중계하지 않아요.
   ============================================================ */
const C = window.GAME_CONFIG || {};
const B = C.briefing || {};
const params = new URLSearchParams(location.search);
const ROOM_KEY = "bjg-briefing-room";
const GAME_KEY = "bangjinip2-" + C.year;

let room = (params.get("room") || "").trim().toLowerCase();
try { if (room) localStorage.setItem(ROOM_KEY, room); else room = localStorage.getItem(ROOM_KEY) || ""; } catch (e) { }
if (!room) room = (B.room || "").trim();
const TEST = params.has("test") || params.has("admin");

if (room && /^[a-z0-9]{12,40}$/.test(room) && B.firebase && B.firebase.apiKey && !TEST) {
  start().catch(e => console.warn("[브리핑룸 중계] 연결 실패", e));
}

async function start() {
  addHqButton();
  const base = "https://www.gstatic.com/firebasejs/10.12.2/";
  const [{ initializeApp }, au, fs] = await Promise.all([
    import(base + "firebase-app.js"), import(base + "firebase-auth.js"), import(base + "firebase-firestore.js")
  ]);
  const app = initializeApp(B.firebase, "briefing");
  const auth = au.getAuth(app), db = fs.getFirestore(app);
  const uid = await new Promise((res, rej) => {
    const un = au.onAuthStateChanged(auth, u => { if (u) { un(); res(u.uid); } else au.signInAnonymously(auth).catch(rej); });
  });
  const R = (...p) => fs.doc(db, "rooms", room, ...p);
  const SENT_KEY = "bjg-briefing-sent-" + room + "-" + uid;
  let sent = -1; try { sent = parseInt(localStorage.getItem(SENT_KEY) || "-1", 10); } catch (e) { }
  let nick = null, blocked = false, chain = Promise.resolve();

  async function ensureMember(name) {
    if (nick || blocked) return !blocked;
    try { if ((await fs.getDoc(R("bans", uid))).exists()) { blocked = true; return false; } } catch (e) { }
    const m = await fs.getDoc(R("members", uid));
    if (m.exists()) { nick = m.data().nick; return true; }
    const n = String(name).trim().slice(0, 20) || "참가자";
    await fs.setDoc(R("members", uid), { nick: n, joinedAt: fs.serverTimestamp(), lastPostAt: fs.serverTimestamp(), admin: false });
    nick = n; return true;
  }
  async function sync(st) {
    if (!st || !st.name || !st.start) return;
    const doors = st.m1 ? (st.m2 ? (st.m3 ? 3 : 2) : 1) : 0;
    if (doors <= sent) return;
    if (!(await ensureMember(st.name))) return;
    const data = { nick, doors, ts: fs.serverTimestamp() };
    for (let n = Math.max(0, sent + 1); n <= doors; n++) data["d" + n] = fs.serverTimestamp();
    if (doors === 3 && st.end && st.start) data.clearSec = Math.min(86400, Math.max(0, Math.round((st.end - st.start) / 1000)));
    await fs.setDoc(R("progress", uid), data, { merge: true });
    sent = doors; try { localStorage.setItem(SENT_KEY, String(doors)); } catch (e) { }
  }
  const queue = st => { chain = chain.then(() => sync(st)).catch(e => console.warn("[브리핑룸 중계]", e)); };

  // 게임이 저장할 때마다 보내주는 신호를 받아요. 처음엔 저장된 진행 상황부터 확인해요.
  window.addEventListener("bjg:state", e => queue(e.detail));
  try { queue(JSON.parse(localStorage.getItem(GAME_KEY) || "null")); } catch (e) { }
}

function addHqButton() {
  if (!B.site) return;
  const a = document.createElement("a");
  a.href = B.site.replace(/\/?$/, "/") + "#" + room;
  a.target = "_blank"; a.rel = "noopener";
  a.textContent = "📣 본부방";
  a.setAttribute("aria-label", "브리핑룸 본부방 열기");
  a.style.cssText = "position:fixed;right:calc(12px + env(safe-area-inset-right,0px));bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:9999;" +
    "background:rgba(14,110,102,.92);color:#fff;font:600 13px/1 'Noto Sans KR',system-ui,sans-serif;padding:9px 12px;border-radius:999px;" +
    "text-decoration:none;box-shadow:0 4px 14px rgba(0,0,0,.3)";
  document.body.appendChild(a);
}
