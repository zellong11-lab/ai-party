/* 방진입게임 봉인 도우미 (게임과 설정도구가 함께 씀) — 고치지 마세요 */
(function(){
  "use strict";
  var enc = new TextEncoder(), dec = new TextDecoder();
  var KEY = enc.encode("bjg-seal-2026-xmas");

  // 대소문자·띄어쓰기·기호를 무시하고 비교하기 위한 정규화
  function norm(s){ return String(s || "").normalize("NFC").toLowerCase().replace(/[\s\-_.,'"!?~·]/g, ""); }

  function hex(buf){
    return Array.prototype.map.call(new Uint8Array(buf), function(b){ return ("0" + b.toString(16)).slice(-2); }).join("");
  }
  // 정답 확인용 지문(해시): 정답 자체는 저장하지 않음
  function hash(s){
    return crypto.subtle.digest("SHA-256", enc.encode("bjg-answer:" + norm(s))).then(hex);
  }

  function mix(bytes){
    var out = new Uint8Array(bytes.length);
    for(var i = 0; i < bytes.length; i++) out[i] = bytes[i] ^ KEY[i % KEY.length] ^ ((i * 31) & 255);
    return out;
  }
  // 소스를 열어봐도 바로 읽히지 않도록 봉인 (완벽한 암호화는 아님)
  function seal(str){
    var b = mix(enc.encode(String(str))), bin = "";
    for(var i = 0; i < b.length; i++) bin += String.fromCharCode(b[i]);
    return btoa(bin);
  }
  function unseal(b64){
    var bin = atob(b64), arr = new Uint8Array(bin.length);
    for(var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return dec.decode(mix(arr));
  }

  window.BJG_CRYPTO = { norm: norm, hash: hash, seal: seal, unseal: unseal };
})();
