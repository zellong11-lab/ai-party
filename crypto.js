/* 방진입게임 암호화 도우미 (게임과 설정도구가 함께 씀) — 고치지 마세요 */
(function(){
  "use strict";
  var enc = new TextEncoder(), dec = new TextDecoder();

  // 대소문자·띄어쓰기·기호를 무시하고 비교하기 위한 정규화
  function norm(s){ return String(s || "").normalize("NFC").toLowerCase().replace(/[\s\-_.,'"!?~·]/g, ""); }

  function toB64(buf){
    var bytes = new Uint8Array(buf), bin = "";
    for(var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function fromB64(s){
    var bin = atob(s), out = new Uint8Array(bin.length);
    for(var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function hex(buf){
    return Array.prototype.map.call(new Uint8Array(buf), function(b){ return ("0" + b.toString(16)).slice(-2); }).join("");
  }

  // 정답 확인용 해시: 정답 자체는 저장하지 않고 지문만 저장
  function hash(s){
    return crypto.subtle.digest("SHA-256", enc.encode("bjg-answer:" + norm(s))).then(hex);
  }

  function deriveKey(password, salt){
    return crypto.subtle.importKey("raw", enc.encode("bjg-key:" + norm(password)), "PBKDF2", false, ["deriveKey"])
      .then(function(base){
        return crypto.subtle.deriveKey(
          { name: "PBKDF2", salt: salt, iterations: 150000, hash: "SHA-256" },
          base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
      });
  }

  // 최종 장소 정보를 문지기 비밀번호로 잠금
  function encrypt(obj, password){
    var salt = crypto.getRandomValues(new Uint8Array(16));
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return deriveKey(password, salt).then(function(key){
      return crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, enc.encode(JSON.stringify(obj)));
    }).then(function(ct){
      return { salt: toB64(salt), iv: toB64(iv), data: toB64(ct) };
    });
  }

  function decrypt(box, password){
    return deriveKey(password, fromB64(box.salt)).then(function(key){
      return crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(box.iv) }, key, fromB64(box.data));
    }).then(function(pt){ return JSON.parse(dec.decode(pt)); });
  }

  window.BJG_CRYPTO = { norm: norm, hash: hash, encrypt: encrypt, decrypt: decrypt };
})();
