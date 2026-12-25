// v138: locks and opens GID backup files. The same file runs in the Edge Function (lock), in the app (make and check a recovery key,
// open a copy) and in tools/restore-backup.mjs. Only Web Crypto, nothing from outside.
// File: "GIDBAK1\n" · 4 bytes header length · header JSON { v, key_id, made, wrapped, iv } · AES-256-GCM of gzip(JSON).
// "wrapped" = the one-time AES key, locked with the RSA-3072 public key. The header is protected by the lock too (additional data).
(function (G) {
  const MAGIC = "GIDBAK1\n", RSA = { name: "RSA-OAEP", hash: "SHA-256" }, te = new TextEncoder(), td = new TextDecoder();
  const b64 = (buf) => { const a = new Uint8Array(buf); let s = ""; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return btoa(s); };
  const un64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  const idOf = async (spki) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", spki)).slice(0, 4)).map((x) => x.toString(16).padStart(2, "0")).join("").toUpperCase();
  async function makeKey() {
    const k = await crypto.subtle.generateKey({ ...RSA, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) }, true, ["encrypt", "decrypt"]);
    const spki = await crypto.subtle.exportKey("spki", k.publicKey), pkcs = await crypto.subtle.exportKey("pkcs8", k.privateKey);
    return { id: await idOf(spki), public: b64(spki), private: b64(pkcs) };
  }
  const keyFile = (k, day) => ["GID RECOVERY KEY " + k.id, "Made " + day, "",
    "This file opens the backup copies of the GID database. Without it, nobody can open them, also not your developer.",
    "Keep it on two USB sticks in two safe places. Do not send it by chat or email, and do not keep it on Google Drive.", "",
    "-----BEGIN GID RECOVERY KEY-----", k.private.replace(/(.{64})/g, "$1\n").trim(), "-----END GID RECOVERY KEY-----", ""].join("\r\n");
  function readKeyFile(text) {
    const m = /-----BEGIN GID RECOVERY KEY-----([\s\S]+?)-----END GID RECOVERY KEY-----/.exec(String(text || "")), id = /GID RECOVERY KEY ([0-9A-F]{8})/.exec(String(text || ""));
    if (!m || !id) throw new Error("This is not a GID recovery key file.");
    return { id: id[1], private: m[1].replace(/[^A-Za-z0-9+/=]/g, "") };
  }
  async function lock(data, publicKey, keyId) {
    const rsa = await crypto.subtle.importKey("spki", un64(publicKey), RSA, false, ["encrypt"]);
    const aes = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt"]), iv = crypto.getRandomValues(new Uint8Array(12));
    const wrapped = await crypto.subtle.encrypt(RSA, rsa, await crypto.subtle.exportKey("raw", aes));
    const head = te.encode(JSON.stringify({ v: 1, key_id: keyId, made: data.made, wrapped: b64(wrapped), iv: b64(iv) }));
    const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: head }, aes, await pipe(te.encode(JSON.stringify(data)), new CompressionStream("gzip"))));
    const out = new Uint8Array(12 + head.length + body.length);
    out.set(te.encode(MAGIC)); new DataView(out.buffer).setUint32(8, head.length); out.set(head, 12); out.set(body, 12 + head.length);
    return out;
  }
  function split(file) {
    const f = new Uint8Array(file);
    if (f.length < 40 || td.decode(f.subarray(0, 8)) !== MAGIC) throw new Error("This is not a GID backup file.");
    const n = new DataView(f.buffer, f.byteOffset).getUint32(8); if (n > 5000 || 12 + n >= f.length) throw new Error("This backup file is damaged.");
    const head = f.subarray(12, 12 + n); return { raw: head, head: JSON.parse(td.decode(head)), body: f.subarray(12 + n) };
  }
  async function open(file, key) {
    const s = split(file);
    if (s.head.key_id !== key.id) throw new Error("This copy was locked with recovery key " + s.head.key_id + ". You chose key " + key.id + ".");
    let zip;
    try {
      const rsa = await crypto.subtle.importKey("pkcs8", un64(key.private), RSA, false, ["decrypt"]);
      const aes = await crypto.subtle.importKey("raw", await crypto.subtle.decrypt(RSA, rsa, un64(s.head.wrapped)), "AES-GCM", false, ["decrypt"]);
      zip = await crypto.subtle.decrypt({ name: "AES-GCM", iv: un64(s.head.iv), additionalData: s.raw }, aes, s.body);
    } catch (e) { throw new Error("The copy did not open: the file is damaged or the key is wrong."); }
    return JSON.parse(td.decode(await pipe(zip, new DecompressionStream("gzip"))));
  }
  G.GID_PACK = { makeKey, keyFile, readKeyFile, lock, open, split };
})(globalThis);
