import { CHARACTERS } from './characters';

export const CHARACTER_MODEL_MAP = CHARACTERS.reduce((acc, char) => {
  acc[char.id] = {
    characterId: char.id,
    name: char.name,
    modelUrl: `/models/characters/${char.id}.glb`,
    scale: 1,
    yOffset: 0,
    accentColor: char.primaryColor,
    clips: {
      idle: 'Idle',
      walk: 'Walk',
      run: 'Run',
    },
  };
  return acc;
}, {});

export function getCharacterModelConfig(characterId) {
  return CHARACTER_MODEL_MAP[characterId] || CHARACTER_MODEL_MAP.ninja;
}
