const { VALID_CHARACTER_IDS } = require('./constants');

function sanitizeText(value, maxLength = 80) {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/\s+/g, ' ').slice(0, maxLength);
}

function validateRegistrationPayload(body = {}) {
  const name = sanitizeText(body.name, 40);
  const characterId = sanitizeText(body.characterId, 30).toLowerCase();
  const chipsChoice = sanitizeText(body.chipsChoice, 60);

  const errors = [];

  if (name.length < 2) {
    errors.push('Player name must be at least 2 characters.');
  }
  if (!/^[a-zA-Z0-9 ._-]+$/.test(name)) {
    errors.push('Player name can only contain letters, numbers, spaces, dots, hyphens, and underscores.');
  }
  if (!VALID_CHARACTER_IDS.includes(characterId)) {
    errors.push('Please select a valid adventure character.');
  }
  if (chipsChoice.length < 2) {
    errors.push('Please enter the chips brand/flavour you are bringing.');
  }

  return {
    valid: errors.length === 0,
    errors,
    data: { name, characterId, chipsChoice },
  };
}

module.exports = {
  sanitizeText,
  validateRegistrationPayload,
};
