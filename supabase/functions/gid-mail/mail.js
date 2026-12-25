// v136: the words of the two emails GID can send (no other text is possible). Pure, tested by tests/test_v136_mail.mjs.
export function readJob(b) {
  const to = String(b?.to ?? ""), code = String(b?.code ?? ""), kind = b?.kind === "check" ? "check" : "code";
  if (to.length > 120 || !/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/.test(to) || !/^\d{6}$/.test(code)) return null;
  const line = (x) => String(x ?? "").replace(/[^\p{L}\p{M}\p{N} ·():]/gu, "").slice(0, 60);
  return { to, code, kind, info: line(b.info), at: line(b.at) };
}
const esc = (x) => x.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export function letter(j) {
  const inn = j.kind === "code";
  const top = inn ? "Your GID sign-in code" : "Confirm your email for GID";
  const why = inn ? `Asked on ${j.info || "a new device"} · ${j.at}. It works for 10 minutes.` : "Type this code in My account. It works for 10 minutes.";
  const never = "Never give it to anyone, not even GID staff.";
  const not = inn ? "Not you? Somebody knows your password: change it in GID now." : "Not you? Ignore this email.";
  const km = inn ? "លេខកូដចូល GID របស់អ្នក ប្រើបាន ១០ នាទី។ កុំប្រាប់អ្នកណាឱ្យសោះ។ បើមិនមែនជាអ្នក សូមប្តូរពាក្យសម្ងាត់ភ្លាម។" : "សូមវាយលេខកូដនេះនៅ «គណនីរបស់ខ្ញុំ»។ ប្រើបាន ១០ នាទី។ បើមិនមែនជាអ្នក សូមកុំខ្វល់។";
  return {
    subject: top,
    text: `${top}: ${j.code}\n\n${why}\n${never}\n${not}\n\n${km}\n\nGreen In Design Management System`,
    html: `<div style="font-family:Arial,'Noto Sans Khmer',sans-serif;max-width:460px;margin:auto;color:#14261c;font-size:15px;line-height:1.6"><p style="margin:0 0 6px;font-weight:bold">${top}</p>` +
      `<p style="margin:0 0 14px;padding:14px 18px;background:#eaf5e4;border-radius:12px;font-size:32px;font-weight:bold;letter-spacing:6px">${j.code}</p>` +
      `<p style="margin:0 0 10px">${esc(why)}<br>${never}<br><b>${not}</b></p><p style="margin:0 0 14px">${km}</p><p style="margin:0;color:#62756a;font-size:13px">Green In Design Management System</p></div>`,
  };
}
