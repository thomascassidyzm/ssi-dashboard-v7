'use strict';

// Tom approved this exact warmth setting by ear (/d/8c20332e, cs #974).
// This is mastering only: the archived capture and the recorder stay untouched.
const PHONE_EQ = 'equalizer=f=180:t=q:w=0.9:g=3,equalizer=f=3500:t=q:w=1.2:g=-1.5,highshelf=f=9000:g=-2';

function isPhoneCapture(device) {
  const record = String(device || '');
  const deviceClass = /\bclass:(phone|plugged_in)\b/i.exec(record);
  if (deviceClass) return deviceClass[1].toLowerCase() === 'phone';
  // Older takes have a phone mic label or mobile UA. capture:phone is merely
  // a processing profile, also used on laptop microphones, so is NOT evidence.
  return /\b(iPhone|iPad|iPod|Android|Mobile)\b/i.test(record) ||
    /\bphone\s+(mic|microphone)\b/i.test(record.split(' · ')[0]);
}

module.exports = { PHONE_EQ, isPhoneCapture };
