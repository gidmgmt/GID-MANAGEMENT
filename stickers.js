/* GID Management System - chat stickers (v107, designs approved by Jack 21 Dec 2026).
   Three sets: A "Builder" (Bud, the site engineer in the green GID hard hat), B "Dee" (the GID green diamond),
   C "Stamps" (office stamps, English + Khmer). Drawn as inline SVG from fixed shapes in this file only:
   no text typed by people ever goes into a sticker. The shared shapes (ids gidst-*) are put in the page once.
   A sticker message keeps only its key (a1..a8, b1..b8, c1..c8); the server refuses any other key. */
(function () {
  "use strict";
  const DEFS = '<defs><clipPath id="gidst-dc"><rect x="-30" y="-30" width="60" height="60" rx="16"/></clipPath>'
    + '<symbol id="gidst-bg" viewBox="0 0 120 120"><circle cx="60" cy="58" r="54" fill="#fff" stroke="#D9E8D2" stroke-width="3"/></symbol>'
    + '<symbol id="gidst-bud" viewBox="0 0 120 120"><rect x="38" y="74" width="44" height="30" rx="13" fill="#8CC63F"/><rect x="38" y="85" width="44" height="5" fill="#FFD43B"/><rect x="57" y="74" width="6" height="30" fill="#6FAE2E"/><circle cx="60" cy="56" r="23" fill="#F6D2B0"/><path d="M35 54 Q35 26 60 26 Q85 26 85 54 Z" fill="#2E8B3A"/><ellipse cx="50" cy="36" rx="8" ry="4" fill="#5DB34E" transform="rotate(-25 50 36)"/><rect x="31" y="51" width="58" height="8" rx="4" fill="#1E6B2A"/><rect x="56" y="35" width="8" height="8" rx="2" fill="#fff" transform="rotate(45 60 39)"/><ellipse cx="45" cy="69" rx="4.5" ry="2.6" fill="#F49AA0"/><ellipse cx="75" cy="69" rx="4.5" ry="2.6" fill="#F49AA0"/></symbol>'
    + '<symbol id="gidst-dee" viewBox="0 0 120 120"><ellipse cx="48" cy="99" rx="8" ry="4.5" fill="#1E6B2A"/><ellipse cx="72" cy="99" rx="8" ry="4.5" fill="#1E6B2A"/><g transform="translate(60 58) rotate(45)"><g clip-path="url(#gidst-dc)"><rect x="-30" y="-30" width="60" height="60" fill="#2E8B3A"/><rect x="-30" y="-30" width="60" height="30" fill="#8CC63F"/></g></g><ellipse cx="47" cy="70" rx="5" ry="3" fill="#F49AA0" opacity=".9"/><ellipse cx="73" cy="70" rx="5" ry="3" fill="#F49AA0" opacity=".9"/></symbol></defs>';

  const SPARK = (x, y, s, c) => `<path d="M${x} ${y - 4 * s} l${s} ${3 * s} l${3 * s} ${s} l${-3 * s} ${s} l${-s} ${3 * s} l${-s} ${-3 * s} l${-3 * s} ${-s} l${3 * s} ${-s} Z" fill="${c || "#FFD43B"}"/>`;
  const DROP = (x, y, c) => `<path d="M${x} ${y} q-4 6 0 9 q4 -3 0 -9 Z" fill="${c || "#6EC1F0"}"/>`;

  // [key, English, Khmer, drawing, English pill x, English pill width]
  const A = [
    ["a1", "OK boss!", "បាទបង!", '<path d="M80 86 L92 72" stroke="#8CC63F" stroke-width="9" stroke-linecap="round"/><use href="#gidst-bud"/><circle cx="94" cy="68" r="8" fill="#F6D2B0"/><rect x="91" y="52" width="6" height="14" rx="3" fill="#F6D2B0"/><path d="M47 61 Q51 57 55 61" stroke="#2B2B2B" stroke-width="2.8" fill="none" stroke-linecap="round"/><ellipse cx="69" cy="60" rx="3.2" ry="4.2" fill="#2B2B2B"/><circle cx="70" cy="58.5" r="1.2" fill="#fff"/><path d="M52 70 Q60 78 68 70 Z" fill="#B23A48"/>', 31, 58],
    ["a2", "On my way!", "កំពុងមក!", '<path d="M10 52 h18 M14 64 h14 M10 76 h18" stroke="#9BB8A0" stroke-width="3.5" stroke-linecap="round"/><g transform="rotate(-10 60 70)"><use href="#gidst-bud"/><ellipse cx="52" cy="59" rx="3.2" ry="4.2" fill="#2B2B2B"/><ellipse cx="68" cy="59" rx="3.2" ry="4.2" fill="#2B2B2B"/><circle cx="53" cy="57.5" r="1.2" fill="#fff"/><circle cx="69" cy="57.5" r="1.2" fill="#fff"/><ellipse cx="60" cy="72" rx="5" ry="4" fill="#B23A48"/></g><circle cx="24" cy="98" r="6" fill="#E9EFE6"/><circle cx="33" cy="101" r="4" fill="#E9EFE6"/>', 25, 70],
    ["a3", "So hot!", "ក្តៅណាស់!", '<g stroke="#FFB020" stroke-width="3" stroke-linecap="round"><path d="M98 10 v6 M98 36 v6 M82 26 h6 M108 26 h6 M87 15 l4 4 M105 33 l4 4 M87 37 l4 -4 M105 19 l4 -4"/></g><circle cx="98" cy="26" r="9" fill="#FFD43B"/><use href="#gidst-bud"/><path d="M48 57 l6 3 l-6 3 M72 57 l-6 3 l6 3" stroke="#2B2B2B" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M51 73 q3 -3 6 0 t6 0 t6 0" stroke="#B23A48" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M33 62 q-4 6 0 9 q4 -3 0 -9 Z" fill="#6EC1F0"/><path d="M87 64 q-3 5 0 7 q3 -2 0 -7 Z" fill="#6EC1F0"/>', 31, 58],
    ["a4", "Done!", "រួចហើយ!", '<use href="#gidst-bud"/><path d="M47 61 Q51 57 55 61 M65 61 Q69 57 73 61" stroke="#2B2B2B" stroke-width="2.8" fill="none" stroke-linecap="round"/><path d="M53 69 Q60 75 67 69" stroke="#B23A48" stroke-width="2.8" fill="none" stroke-linecap="round"/><rect x="70" y="72" width="26" height="32" rx="4" fill="#fff" stroke="#1E6B2A" stroke-width="2.5"/><rect x="77" y="69" width="12" height="6" rx="2" fill="#1E6B2A"/><path d="M76 89 l5 5 l10 -11" stroke="#2E8B3A" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="72" cy="94" r="6" fill="#F6D2B0"/><path d="M22 30 l3 -8 l3 8 l8 3 l-8 3 l-3 8 l-3 -8 l-8 -3 Z" fill="#FFD43B"/>', 36, 48],
    // a5 Rain - stop work: GID umbrella, rain drops, worried face
    ["a5", "Rain - stop work", "ភ្លៀង ឈប់ការងារ", DROP(12, 40) + DROP(21, 60) + DROP(10, 78) + DROP(106, 40) + DROP(98, 60) + DROP(108, 78) + DROP(30, 86)
      + '<use href="#gidst-bud"/><path d="M60 20 V26" stroke="#5B4636" stroke-width="3"/>'
      + '<g transform="translate(0 3)"><path d="M18 22 Q60 -18 102 22 Q95 16 88 22 Q81 16 74 22 Q67 16 60 22 Q53 16 46 22 Q39 16 32 22 Q25 16 18 22 Z" fill="#2E8B3A"/><path d="M60 2 L46 22 Q53 16 60 22 Q67 16 74 22 Z" fill="#8CC63F"/><path d="M32 22 Q36 9 60 2 Q40 12 46 22 Z" fill="#5DB34E" opacity=".7"/><circle cx="60" cy="2.5" r="2.5" fill="#1E6B2A"/></g>'
      + '<path d="M46 63 L54 60.5 M66 60.5 L74 63" stroke="#2B2B2B" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="52" cy="66" rx="3" ry="3.6" fill="#2B2B2B"/><ellipse cx="68" cy="66" rx="3" ry="3.6" fill="#2B2B2B"/><circle cx="53" cy="64.8" r="1" fill="#fff"/><circle cx="69" cy="64.8" r="1" fill="#fff"/><path d="M54 75 q3 -2.5 6 0 t6 0" stroke="#B23A48" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
      + '<path d="M60 90 V101 q0 5 -5 5 q-4 0 -4 -4" stroke="#5B4636" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="60" cy="90" r="6" fill="#F6D2B0"/>', 14, 92],
    // a6 Lunch time!: rice bowl with chopsticks, steam, happy face
    ["a6", "Lunch time!", "ម៉ោងបាយ!", '<use href="#gidst-bud"/><path d="M47 61 Q51 57 55 61 M65 61 Q69 57 73 61" stroke="#2B2B2B" stroke-width="2.8" fill="none" stroke-linecap="round"/><path d="M52 70 Q60 79 68 70 Z" fill="#B23A48"/><path d="M57 74 Q60 72 63 74 Q60 77 57 74 Z" fill="#F49AA0"/>'
      + '<path d="M92 38 q-4 -5 0 -10 t0 -10 M101 42 q-4 -5 0 -10 t0 -10" stroke="#B9C9BC" stroke-width="2.6" fill="none" stroke-linecap="round"/>'
      + '<path d="M95 66 L112 40 M100 67 L116 44" stroke="#A0522D" stroke-width="2.6" stroke-linecap="round"/>'
      + '<path d="M78 66 Q94 50 110 66 Z" fill="#fff" stroke="#E2E6E1" stroke-width="1.5"/><ellipse cx="88" cy="61" rx="1.6" ry="1" fill="#E2E6E1"/><ellipse cx="96" cy="58" rx="1.6" ry="1" fill="#E2E6E1"/><ellipse cx="102" cy="62" rx="1.6" ry="1" fill="#E2E6E1"/>'
      + '<path d="M75 66 H113 Q111 88 94 88 Q77 88 75 66 Z" fill="#E8574F"/><path d="M77 72 H111" stroke="#fff" stroke-width="2.2" opacity=".85"/><circle cx="85" cy="79" r="1.8" fill="#FFD43B"/><circle cx="94" cy="81" r="1.8" fill="#FFD43B"/><circle cx="103" cy="79" r="1.8" fill="#FFD43B"/>'
      + '<circle cx="94" cy="92" r="7" fill="#F6D2B0"/>' + SPARK(22, 34, 2.2), 27, 66],
    // a7 Need help!: both arms waving, worried brows, sweat drop
    ["a7", "Need help!", "ជួយផង!", '<path d="M42 86 L25 60 M78 86 L95 60" stroke="#8CC63F" stroke-width="9" stroke-linecap="round"/><use href="#gidst-bud"/><circle cx="23" cy="56" r="8" fill="#F6D2B0"/><circle cx="97" cy="56" r="8" fill="#F6D2B0"/>'
      + '<path d="M9 48 q-4 7 0 14 M14 44 q-6 11 0 22 M111 48 q4 7 0 14 M106 44 q6 11 0 22" stroke="#9BB8A0" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
      + '<path d="M45 63 L54 59.5 M66 59.5 L75 63" stroke="#2B2B2B" stroke-width="2.6" stroke-linecap="round"/><ellipse cx="52" cy="66.5" rx="3.2" ry="4" fill="#2B2B2B"/><ellipse cx="68" cy="66.5" rx="3.2" ry="4" fill="#2B2B2B"/><circle cx="53" cy="65" r="1.2" fill="#fff"/><circle cx="69" cy="65" r="1.2" fill="#fff"/><ellipse cx="60" cy="75.5" rx="3.6" ry="3.2" fill="#B23A48"/>'
      + DROP(86, 40) + '<rect x="101" y="14" width="5" height="13" rx="2.5" fill="#E8574F"/><circle cx="103.5" cy="32" r="2.8" fill="#E8574F"/><rect x="14" y="14" width="5" height="13" rx="2.5" fill="#E8574F"/><circle cx="16.5" cy="32" r="2.8" fill="#E8574F"/>', 28, 64],
    // a8 Good morning!: sunrise on the left, coffee cup with steam
    ["a8", "Good morning!", "អរុណសួស្តី!", '<g stroke="#FFB020" stroke-width="3" stroke-linecap="round"><path d="M26 18 v6 M10 30 l5 4 M42 30 l-5 4 M5 44 h6 M41 44 h6"/></g><path d="M13 46 A13 13 0 0 1 39 46 Z" fill="#FFD43B"/><path d="M6 46 Q20 41 30 45 T48 46" stroke="#8CC63F" stroke-width="3" fill="none" stroke-linecap="round"/>'
      + '<use href="#gidst-bud"/><path d="M47 61 Q51 57 55 61" stroke="#2B2B2B" stroke-width="2.8" fill="none" stroke-linecap="round"/><ellipse cx="69" cy="60" rx="3.2" ry="4.2" fill="#2B2B2B"/><circle cx="70" cy="58.5" r="1.2" fill="#fff"/><path d="M53 70 Q60 76 67 70" stroke="#B23A48" stroke-width="2.8" fill="none" stroke-linecap="round"/>'
      + '<path d="M90 62 q-3 -4 0 -8 t0 -8 M98 62 q-3 -4 0 -8 t0 -8" stroke="#B9C9BC" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
      + '<path d="M104 74 h4 a6 6 0 0 1 0 12 h-4" stroke="#1E6B2A" stroke-width="3" fill="none"/><path d="M80 68 H106 V92 Q106 98 100 98 H86 Q80 98 80 92 Z" fill="#fff" stroke="#1E6B2A" stroke-width="2.5"/><ellipse cx="93" cy="69.5" rx="11.5" ry="2.5" fill="#8B5A2B"/><rect x="86" y="80" width="14" height="8" rx="2" fill="#2E8B3A" transform="rotate(45 93 84)"/><rect x="90" y="81" width="6" height="6" rx="1" fill="#fff" transform="rotate(45 93 84)"/>'
      + '<circle cx="80" cy="90" r="7" fill="#F6D2B0"/>', 24, 72]
  ];
  const B = [
    ["b1", "Great job!", "ល្អណាស់!", '<path d="M36 64 L22 44 M84 64 L98 44" stroke="#1E6B2A" stroke-width="5" stroke-linecap="round"/><circle cx="21" cy="42" r="5" fill="#1E6B2A"/><circle cx="99" cy="42" r="5" fill="#1E6B2A"/><use href="#gidst-dee"/><ellipse cx="51" cy="58" rx="6" ry="7" fill="#fff"/><ellipse cx="69" cy="58" rx="6" ry="7" fill="#fff"/><circle cx="52" cy="59" r="3.5" fill="#1B1B1B"/><circle cx="70" cy="59" r="3.5" fill="#1B1B1B"/><path d="M53 70 Q60 78 67 70 Z" fill="#B23A48"/><path d="M18 20 l3 -7 l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3 Z" fill="#FFD43B"/><path d="M96 16 l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 Z" fill="#FFD43B"/>', 28, 64],
    ["b2", "Thank you!", "អរគុណ!", '<use href="#gidst-dee"/><path d="M38 76 L56 82 M82 76 L64 82" stroke="#1E6B2A" stroke-width="5" stroke-linecap="round"/><circle cx="60" cy="82" r="6" fill="#1E6B2A"/><path d="M46 60 Q51 55 56 60 M64 60 Q69 55 74 60" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M55 69 Q60 73 65 69" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M92 22 c-4 -6 -12 -2 -8 5 l8 8 l8 -8 c4 -7 -4 -11 -8 -5 Z" fill="#F0607A"/><path d="M22 34 c-3 -4 -8 -1 -5 3 l5 5 l5 -5 c3 -4 -2 -7 -5 -3 Z" fill="#F49AA0"/>', 28, 64],
    ["b3", "Let me check", "ចាំពិនិត្យ", '<use href="#gidst-dee"/><path d="M38 72 L50 76" stroke="#1E6B2A" stroke-width="5" stroke-linecap="round"/><path d="M82 72 L88 64" stroke="#1E6B2A" stroke-width="5" stroke-linecap="round"/><ellipse cx="51" cy="58" rx="6" ry="7" fill="#fff"/><circle cx="53" cy="56" r="3.5" fill="#1B1B1B"/><circle cx="70" cy="57" r="13" fill="#E6F4FF" fill-opacity=".7" stroke="#1E6B2A" stroke-width="4"/><circle cx="72" cy="55" r="5" fill="#1B1B1B"/><path d="M79 66 L90 78" stroke="#1E6B2A" stroke-width="6" stroke-linecap="round"/><path d="M54 72 h8" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><circle cx="96" cy="22" r="11" fill="#fff" stroke="#2E8B3A" stroke-width="2.5"/><text x="96" y="27" text-anchor="middle" font-size="14" font-weight="500" fill="#2E8B3A">?</text>', 22, 76],
    ["b4", "Well done team!", "ក្រុមធ្វើបានល្អ!", '<path d="M60 2 L48 24 L72 24 Z" fill="#FFD43B"/><circle cx="60" cy="3" r="4" fill="#F0607A"/><path d="M52 17 h16" stroke="#F0607A" stroke-width="3"/><path d="M36 64 L24 56 M84 64 L96 56" stroke="#1E6B2A" stroke-width="5" stroke-linecap="round"/><use href="#gidst-dee"/><ellipse cx="51" cy="58" rx="6" ry="7" fill="#fff"/><ellipse cx="69" cy="58" rx="6" ry="7" fill="#fff"/><circle cx="51" cy="60" r="3.5" fill="#1B1B1B"/><circle cx="69" cy="60" r="3.5" fill="#1B1B1B"/><ellipse cx="60" cy="72" rx="6" ry="5" fill="#B23A48"/><rect x="18" y="28" width="6" height="3" fill="#F0607A" transform="rotate(30 21 29)"/><rect x="96" y="34" width="6" height="3" fill="#6EC1F0" transform="rotate(-25 99 35)"/><circle cx="28" cy="80" r="2.5" fill="#FFB020"/><circle cx="94" cy="84" r="2.5" fill="#8CC63F"/><rect x="90" y="16" width="5" height="3" fill="#FFD43B" transform="rotate(40 92 17)"/><circle cx="16" cy="50" r="2" fill="#6EC1F0"/>', 20, 80],
    // b5 Sorry!: sad eyes, hands pressed together, sweat drop, small tear
    ["b5", "Sorry!", "សុំទោស!", '<use href="#gidst-dee"/><path d="M38 76 L55 82 M82 76 L65 82" stroke="#1E6B2A" stroke-width="5" stroke-linecap="round"/><ellipse cx="57" cy="80" rx="3.6" ry="7" fill="#1E6B2A" transform="rotate(-8 57 80)"/><ellipse cx="63" cy="80" rx="3.6" ry="7" fill="#1E6B2A" transform="rotate(8 63 80)"/>'
      + '<path d="M43 49 L54 45.5 M66 45.5 L77 49" stroke="#1E6B2A" stroke-width="3" stroke-linecap="round"/><ellipse cx="51" cy="58" rx="6" ry="6.5" fill="#fff"/><ellipse cx="69" cy="58" rx="6" ry="6.5" fill="#fff"/><circle cx="51" cy="61" r="3.3" fill="#1B1B1B"/><circle cx="69" cy="61" r="3.3" fill="#1B1B1B"/><path d="M45 55.5 Q51 52 57 55.5 M63 55.5 Q69 52 75 55.5" stroke="#2E8B3A" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
      + '<path d="M54 72 Q60 67.5 66 72" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round"/>' + DROP(42, 64) + DROP(88, 30) + DROP(96, 44), 36, 48],
    // b6 Wow!: big shining eyes, open mouth, sparkles
    ["b6", "Wow!", "អស្ចារ្យ!", '<path d="M37 62 L20 56 M83 62 L100 56" stroke="#1E6B2A" stroke-width="5" stroke-linecap="round"/><circle cx="18" cy="55" r="5" fill="#1E6B2A"/><circle cx="102" cy="55" r="5" fill="#1E6B2A"/><use href="#gidst-dee"/>'
      + '<path d="M42 45 Q50 40 57 44 M63 44 Q70 40 78 45" stroke="#1E6B2A" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="50" cy="57" rx="8" ry="9" fill="#fff"/><ellipse cx="70" cy="57" rx="8" ry="9" fill="#fff"/><circle cx="50" cy="58" r="5" fill="#1B1B1B"/><circle cx="70" cy="58" r="5" fill="#1B1B1B"/><circle cx="52" cy="55.5" r="1.8" fill="#fff"/><circle cx="72" cy="55.5" r="1.8" fill="#fff"/><circle cx="48.5" cy="60" r="0.9" fill="#fff"/><circle cx="68.5" cy="60" r="0.9" fill="#fff"/>'
      + '<ellipse cx="60" cy="76" rx="5" ry="6" fill="#B23A48"/><ellipse cx="60" cy="79" rx="3" ry="2" fill="#F0607A"/>' + SPARK(20, 26, 2.4) + SPARK(100, 22, 2.8) + SPARK(106, 80, 1.6, "#8CC63F") + SPARK(14, 84, 1.6, "#6EC1F0") + SPARK(60, 7, 1.8, "#F0607A"), 38, 44],
    // b7 Hurry up!: running lean, speed lines, alarm clock
    ["b7", "Hurry up!", "ប្រញាប់!", '<path d="M6 50 h18 M10 62 h14 M6 74 h18" stroke="#9BB8A0" stroke-width="3.5" stroke-linecap="round"/><g transform="rotate(10 60 70)"><path d="M84 62 L100 52" stroke="#1E6B2A" stroke-width="5" stroke-linecap="round"/><circle cx="101" cy="51" r="5" fill="#1E6B2A"/><path d="M37 66 L26 76" stroke="#1E6B2A" stroke-width="5" stroke-linecap="round"/><use href="#gidst-dee"/>'
      + '<path d="M43 47 L55 51 M65 51 L77 47" stroke="#1E6B2A" stroke-width="3" stroke-linecap="round"/><ellipse cx="51" cy="58" rx="6" ry="6.5" fill="#fff"/><ellipse cx="69" cy="58" rx="6" ry="6.5" fill="#fff"/><circle cx="54" cy="58.5" r="3.4" fill="#1B1B1B"/><circle cx="72" cy="58.5" r="3.4" fill="#1B1B1B"/><path d="M52 70 Q60 79 68 70 Z" fill="#B23A48"/></g>' + DROP(30, 34) + DROP(22, 44)
      + '<path d="M84 12 l-5 -5 M104 12 l5 -5" stroke="#E8574F" stroke-width="4" stroke-linecap="round"/><circle cx="94" cy="24" r="13" fill="#fff" stroke="#E8574F" stroke-width="3"/><path d="M94 16 V24 L100 28" stroke="#1B1B1B" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="94" cy="24" r="1.6" fill="#E8574F"/>', 30, 60],
    // b8 Good night!: sleeping eyes, night cap, crescent moon, Zzz
    ["b8", "Good night!", "រាត្រីសួស្តី!", '<use href="#gidst-dee"/><path d="M44 32 Q52 6 90 12 Q81 20 76 32 Z" fill="#4A6FD8"/><circle cx="91" cy="12" r="4.5" fill="#fff" stroke="#C9D3F2" stroke-width="1.2"/><rect x="41" y="28" width="38" height="7" rx="3.5" fill="#fff"/>'
      + '<path d="M45 58 Q50 63 55 58 M65 58 Q70 63 75 58" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="60" cy="73" rx="3.4" ry="2.6" fill="#B23A48"/>'
      + '<path d="M19.4 25.3 A11 11 0 1 0 32.7 38.6 A9.5 9.5 0 0 1 19.4 25.3 Z" fill="#FFD43B"/>' + SPARK(12, 58, 1.4) + SPARK(36, 16, 1.2)
      + '<g fill="#2E8B3A" font-weight="800"><text x="94" y="50" font-size="15">Z</text><text x="104" y="38" font-size="11">z</text><text x="110" y="29" font-size="8">z</text></g>', 27, 66]
  ];
  // set C stamps: [key, ENGLISH, Khmer, amber?, angle]
  const C = [["c1", "APPROVED", "អនុម័ត", 0, -5], ["c2", "CHECKED", "បានពិនិត្យ", 0, 4], ["c3", "RECEIVED", "បានទទួល", 0, -4], ["c4", "NEED FIX", "ត្រូវកែ", 1, 5],
    ["c5", "URGENT", "បន្ទាន់", 0, -6], ["c6", "DONE", "រួចរាល់", 0, 4], ["c7", "ON HOLD", "ផ្អាកសិន", 0, -5], ["c8", "CALL ME", "តេមកខ្ញុំ", 0, 6]];
  const stampEn = { c1: "Approved", c2: "Checked", c3: "Received", c4: "Need fix", c5: "Urgent", c6: "Done", c7: "On hold", c8: "Call me" };

  // set D "Team": GID staff 3D avatars (pictures in img/stk/, approved by Jack 22 Dec 2026); the label pill is drawn here (EN/KM)
  const D = [["d1", "OK boss!", "បាទបង!"], ["d2", "Thank you!", "អរគុណ!"], ["d3", "On my way!", "កំពុងមក!"], ["d4", "Done!", "រួចហើយ!"],
    ["d5", "Good morning!", "អរុណសួស្តី!"], ["d6", "Let me check", "ចាំពិនិត្យ"], ["d7", "Lunch time!", "ម៉ោងបាយ!"], ["d8", "Great job!", "ល្អណាស់!"]];
  const BY = {};
  A.concat(B).forEach((s) => { BY[s[0]] = { key: s[0], en: s[1], km: s[2], art: s[3], px: s[4], pw: s[5] }; });
  D.forEach((s) => { const pw = Math.round(s[1].length * 5.6 + 16); BY[s[0]] = { key: s[0], en: s[1], km: s[2], img: "img/stk/" + s[0] + ".webp", px: Math.round(60 - pw / 2), pw }; });
  C.forEach((s) => { BY[s[0]] = { key: s[0], en: stampEn[s[0]], km: s[2], caps: s[1], amber: !!s[3], rot: s[4], stamp: true }; });

  // Khmer width guess: subscripts (coeng + consonant) and most vowel signs sit above/below and add no width
  const kmWidth = (t, fs) => { let n = 0; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i);
    if (c === 0x17D2) { i++; continue; } if ((c >= 0x17B7 && c <= 0x17BD) || (c >= 0x17C6 && c <= 0x17D1 && c !== 0x17C7 && c !== 0x17C8) || c === 0x17DD) continue;
    n += c === 0x20 ? 0.45 : c === 0x21 ? 0.4 : 1; } return n * fs * 0.62; };
  const xmlEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  function pill(s, lang) {
    if (lang === "km") {
      const w = Math.min(112, Math.max(44, Math.round(kmWidth(s.km, 10) + 18))), x = Math.round(60 - w / 2);
      return `<rect x="${x}" y="103" width="${w}" height="17" rx="8.5" fill="#2E8B3A"/><text class="gidst-t km" x="60" y="115.5" text-anchor="middle" font-size="10" fill="#fff">${xmlEsc(s.km)}</text>`;
    }
    return `<rect x="${s.px}" y="104" width="${s.pw}" height="16" rx="8" fill="#2E8B3A"/><text class="gidst-t" x="60" y="115.5" text-anchor="middle" font-size="10" font-weight="500" fill="#fff">${xmlEsc(s.en)}</text>`;
  }
  function stamp(s) {
    const f = s.amber ? "#FDF0E1" : "#E8F5E1", k = s.amber ? "#C9761A" : "#2E8B3A", t1 = s.amber ? "#7A4508" : "#1E5E27", t2 = s.amber ? "#C9761A" : "#2E8B3A";
    return `<g transform="rotate(${s.rot} 60 60)"><rect x="9" y="30" width="102" height="60" rx="12" fill="${f}" stroke="${k}" stroke-width="3"/><rect x="15" y="36" width="90" height="48" rx="8" fill="none" stroke="${k}" stroke-width="1.2" stroke-dasharray="3 2.5" opacity=".7"/>`
      + `<text class="gidst-t" x="60" y="59" text-anchor="middle" font-size="13" font-weight="800" letter-spacing=".8" fill="${t1}">${xmlEsc(s.caps)}</text><text class="gidst-t km" x="60" y="76" text-anchor="middle" font-size="11" fill="${t2}">${xmlEsc(s.km)}</text></g>`;
  }
  function ensureDefs() {
    if (document.getElementById("gidst-defs")) return;
    const box = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    box.setAttribute("id", "gidst-defs"); box.setAttribute("width", "0"); box.setAttribute("height", "0"); box.setAttribute("aria-hidden", "true");
    box.setAttribute("style", "position:absolute;width:0;height:0;overflow:hidden");
    box.innerHTML = DEFS; // fixed shapes from this file only
    document.body.appendChild(box);
  }
  window.GID_STICKERS = {
    sets: [["d", "Team"], ["a", "Builder"], ["b", "Dee"], ["c", "Stamps"]],
    keys: Object.keys(BY),
    has: (k) => Object.prototype.hasOwnProperty.call(BY, k),
    inSet: (set) => Object.keys(BY).filter((k) => k[0] === set),
    label: (k, lang) => { const s = BY[k]; return s ? (lang === "km" ? s.km : s.en) : ""; },
    ensureDefs,
    // the picture of a sticker (lang "km" = Khmer label pill); null for an unknown key
    svg(k, lang, cls) {
      const s = Object.prototype.hasOwnProperty.call(BY, k) ? BY[k] : null; if (!s) return null;
      ensureDefs();
      const lab = lang === "km" ? s.km : s.en;
      return `<svg class="gidst${cls ? " " + cls : ""}" viewBox="0 0 120 120" role="img" aria-label="${xmlEsc(lab)}">${s.stamp ? stamp(s) : s.img ? `<image href="${xmlEsc(s.img)}" x="0" y="0" width="120" height="107" preserveAspectRatio="xMidYMid meet"/>` + pill(s, lang) : '<use href="#gidst-bg"/>' + s.art + pill(s, lang)}</svg>`;
    }
  };
})();
