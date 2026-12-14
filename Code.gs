/**
 * 방진입게임 현황판·사진 저장소 (구글 앱스스크립트)
 * 구글 시트 → 확장 프로그램 → Apps Script 에 이 내용을 통째로 붙여넣으세요.
 * 고친 뒤에는 배포 → 배포 관리 → 연필 → 버전: 새 버전 → 배포 를 해야 반영돼요.
 */

var PHOTO_FOLDER = "방진입게임 사진";
// 관리자 화면에서 장소·코드를 저장할 때 넣는 비밀번호 (바꾸려면 여기 숫자를 고치고 새 버전으로 배포)
var ADMIN_PIN = "1225";
var MISSION_NAMES = ["", "북문 인증샷", "5,000원 영수증"];

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var d = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var name = String(d.name || "익명").slice(0, 20);
    var id = String(d.id || "").slice(0, 40);

    // 관리자 설정 저장 (집결지, 봉인된 최종 장소, 운영진 코드 지문)
    if (d.action === "checkpin") {
      return out_({ ok: String(d.pin || "") === ADMIN_PIN, error: "bad_pin" });
    }
    if (d.action === "settings") {
      if (String(d.pin || "") !== ADMIN_PIN) return out_({ ok: false, error: "bad_pin" });
      var json = JSON.stringify(d.settings || {});
      if (json.length > 8000) return out_({ ok: false, error: "too_big" });
      PropertiesService.getScriptProperties().setProperty("settings", json);
      return out_({ ok: true });
    }
    // 미션 진행 상황: 사람마다 한 줄을 고쳐 씀 (단계 0~3)
    if (d.action === "progress") {
      var stage = Math.max(0, Math.min(3, Number(d.stage) || 0));
      var s = sheet_(ss, "현황", ["ID", "이름", "단계", "상태", "갱신 시각"]);
      var status = stage >= 3 ? "완료" : "미션 " + (stage + 1) + " 진행중";
      var row = findRow_(s, id);
      var values = [[id, name, stage, status, new Date()]];
      if (row) s.getRange(row, 1, 1, 5).setValues(values);
      else s.appendRow(values[0]);
      return out_({ ok: true });
    }
    if (d.action === "photo") {
      var m = String(d.image || "").match(/^data:(image\/[a-z]+);base64,(.+)$/);
      if (!m) return out_({ ok: false, error: "bad_image" });
      var mission = Number(d.mission) || 0;
      var blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], name + "_미션" + mission + "_" + Date.now() + ".jpg");
      var file = folder_().createFile(blob);
      sheet_(ss, "사진", ["시각", "이름", "ID", "사진 링크", "미션"])
        .appendRow([new Date(), name, id, file.getUrl(), MISSION_NAMES[mission] || ("미션 " + mission)]);
      return out_({ ok: true });
    }
    if (d.action === "game") {
      sheet_(ss, "선물잇기", ["시각", "이름", "ID", "점수"]).appendRow([new Date(), name, id, Number(d.score) || 0]);
      return out_({ ok: true });
    }
    if (d.action === "clear") {
      sheet_(ss, "클리어", ["시각", "이름", "ID", "걸린 시간(초)"]).appendRow([new Date(), name, id, Number(d.seconds) || 0]);
      return out_({ ok: true });
    }
    return out_({ ok: false, error: "unknown_action" });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  var action = e.parameter.action || "";
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  // 관리자가 휴대폰으로 저장한 설정
  if (action === "settings") {
    var raw = PropertiesService.getScriptProperties().getProperty("settings");
    return out_({ ok: true, settings: raw ? JSON.parse(raw) : null });
  }

  // 현황판: 모든 참가자의 진행 단계
  if (action === "status") {
    var players = rows_(ss, "현황").filter(function (r) { return r[0]; }).map(function (r) {
      var t = r[4] instanceof Date ? r[4].getTime() : 0;
      return { id: String(r[0]), name: String(r[1]), stage: Number(r[2]) || 0, t: t };
    });
    return out_({ ok: true, players: players });
  }

  // 선물 잇기 최고 점수 (보너스 게임)
  if (action === "board") {
    var top = {};
    rows_(ss, "선물잇기").forEach(function (r) {
      var rec = { id: r[2], name: r[1], score: Number(r[3]) };
      if (!top[rec.id] || rec.score > top[rec.id].score) top[rec.id] = rec;
    });
    var game = Object.keys(top).map(function (k) { return top[k]; });
    game.sort(function (a, b) { return b.score - a.score; });
    return out_({ ok: true, game: game.slice(0, 30) });
  }

  return out_({ ok: true, hello: "방진입게임 서버가 동작 중입니다", version: 4 });
}

function findRow_(s, id) {
  if (!id || s.getLastRow() < 2) return 0;
  var ids = s.getRange(2, 1, s.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) return i + 2;
  return 0;
}
function rows_(ss, name) {
  var s = ss.getSheetByName(name);
  if (!s || s.getLastRow() < 2) return [];
  return s.getRange(2, 1, s.getLastRow() - 1, s.getLastColumn()).getValues();
}
function sheet_(ss, name, header) {
  var s = ss.getSheetByName(name);
  if (!s) { s = ss.insertSheet(name); s.appendRow(header); s.setFrozenRows(1); }
  return s;
}
function folder_() {
  var it = DriveApp.getFoldersByName(PHOTO_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(PHOTO_FOLDER);
}
function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
