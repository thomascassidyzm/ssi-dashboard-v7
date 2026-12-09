// Listening laps are wrapped by course_audio rows in these roles. They speak
// in the course's known slot, while keeping their own role for storage/grants.
const LISTENING_BOOKEND_ROLES = Object.freeze(['bookend_listen_intro', 'bookend_listen_outro'])
const isListeningBookend = (role) => LISTENING_BOOKEND_ROLES.includes(role)
const knownSlotForBookend = (role) => isListeningBookend(role) ? 'known' : role

module.exports = { LISTENING_BOOKEND_ROLES, isListeningBookend, knownSlotForBookend }
