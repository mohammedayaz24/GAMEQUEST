import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertCircle, ArrowRight, CheckCircle2, Cookie, Sparkles, UserCheck } from 'lucide-react';
import api from '../services/api';
import { CHARACTERS, getCharacterById } from '../data/characters';
import CharacterAvatar from '../components/game/CharacterAvatar';
import CharacterPreviewStage3D from '../components/three/CharacterPreviewStage3D';
import { usePlayer } from '../context/PlayerContext';

const POPULAR_CHIPS = [
  "Lay's India's Magic Masala",
  'Kurkure Masala Munch',
  'Bingo! Mad Angles',
  'Doritos Nacho Cheese',
  "Lay's Classic Salted",
  'Uncle Chipps Spicy Treat',
];

export default function RegisterPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { player, setPlayer, setAchievements } = usePlayer();

  const initialChar = searchParams.get('character');
  const validInitial = CHARACTERS.some((c) => c.id === initialChar) ? initialChar : CHARACTERS[0].id;

  const [name, setName] = useState('');
  const [characterId, setCharacterId] = useState(validInitial);
  const [chipsChoice, setChipsChoice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const selectedCharacter = getCharacterById(characterId);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (name.trim().length < 2) {
      setError('Please enter your name (at least 2 characters).');
      return;
    }
    if (chipsChoice.trim().length < 2) {
      setError('Please enter the chips brand/flavour you are bringing.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/players/register', {
        name: name.trim(),
        characterId,
        chipsChoice: chipsChoice.trim(),
      });

      const savedPlayer = {
        ...res.data.player,
        sessionToken: res.data.sessionToken,
      };
      setPlayer(savedPlayer);
      setAchievements(res.data.achievements || []);
      navigate('/profile');
    } catch (err) {
      const msg =
        err?.response?.data?.message || 'Could not complete registration. Check server connection.';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  if (player) {
    const existingChar = getCharacterById(player.characterId);
    return (
      <div className="mx-auto max-w-2xl px-4 sm:px-6 pt-8 sm:pt-12">
        <div className="game-panel p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3 text-emerald-400">
            <CheckCircle2 className="h-6 w-6" />
            <h1 className="font-display text-2xl font-bold text-white">
              You Are Already Registered!
            </h1>
          </div>

          <p className="text-sm text-slate-300">
            Duplicate registration is disabled on this device so everyone keeps one verified quest
            pass.
          </p>

          <div className="rounded-xl border border-white/10 bg-white/5 p-4 flex items-center gap-4">
            <CharacterAvatar character={existingChar} size="md" selected />
            <div>
              <p className="font-display text-lg font-bold text-white">{player.name}</p>
              <p className="text-xs text-amber-300 font-semibold">{player.playerId}</p>
              <p className="text-xs text-slate-400 mt-0.5">Chips: {player.chipsChoice}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link to="/profile" className="game-btn-primary">
              View Player Pass
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/lobby" className="game-btn-secondary">
              Enter Multiplayer Lobby
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-6 sm:pt-10">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">
          Squad Onboarding · No Password Required
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
          Register for CHIPS QUEST
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Pick your name, choose one of 12 characters, and declare the chips packet you are bringing.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-12">
        {/* Left: Form Inputs & Character Picker */}
        <div className="lg:col-span-8 space-y-6">
          <div className="game-panel p-5 sm:p-6 space-y-5">
            <div>
              <label htmlFor="player-name" className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
                Player Name
              </label>
              <input
                id="player-name"
                type="text"
                maxLength={40}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Ayaz, Priya, Karthik"
                className="w-full rounded-xl border border-white/15 bg-black/35 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                required
              />
            </div>

            <div>
              <label htmlFor="chips-choice" className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
                Chips Brand / Flavour You Are Bringing
              </label>
              <input
                id="chips-choice"
                type="text"
                maxLength={60}
                value={chipsChoice}
                onChange={(e) => setChipsChoice(e.target.value)}
                placeholder="e.g., Lay's India's Magic Masala (2 packs)"
                className="w-full rounded-xl border border-white/15 bg-black/35 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                required
              />
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {POPULAR_CHIPS.map((snack) => (
                  <button
                    key={snack}
                    type="button"
                    onClick={() => setChipsChoice(snack)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] transition ${
                      chipsChoice === snack
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {snack}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Character Grid */}
          <div className="game-panel p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-400" />
                Select Your Character
              </h2>
              <span className="text-xs text-slate-400">12 Heroes Available</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {CHARACTERS.map((char) => {
                const isSelected = char.id === characterId;
                return (
                  <button
                    key={char.id}
                    type="button"
                    onClick={() => setCharacterId(char.id)}
                    className={`text-left rounded-xl border p-3 transition-all ${
                      isSelected
                        ? 'border-amber-400 bg-amber-500/15 shadow-lg shadow-amber-500/10'
                        : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                    }`}
                  >
                    <CharacterAvatar character={char} size="sm" selected={isSelected} />
                    <p className="mt-2 text-xs font-bold text-white truncate">{char.name}</p>
                    <p className="text-[11px] text-slate-400 truncate">{char.role}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Live Pass Preview & Submit */}
        <div className="lg:col-span-4">
          <motion.div
            layout
            className="game-panel p-6 sticky top-24 space-y-5 border-amber-400/25"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">
              Live 3D Quest Pass Preview
            </p>

            <CharacterPreviewStage3D
              character={selectedCharacter}
              initialAnimation="Idle"
              heightClass="h-48"
            />

            <div className="flex items-center gap-3">
              <CharacterAvatar character={selectedCharacter} size="md" selected />
              <div>
                <h3 className="font-display text-xl font-bold text-white">
                  {name.trim() || 'Your Player Name'}
                </h3>
                <p className="text-xs text-amber-300 font-medium">
                  {selectedCharacter.name} ({selectedCharacter.id})
                </p>
                <p className="text-[11px] text-slate-400">{selectedCharacter.role}</p>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/30 p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <Cookie className="h-3.5 w-3.5 text-amber-400" />
                  Chips Loadout
                </span>
                <span className="font-semibold text-white truncate max-w-[170px]">
                  {chipsChoice.trim() || 'Pending'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                  Starting XP
                </span>
                <span className="font-semibold text-emerald-400">+100 XP</span>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200 space-y-1.5">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                  <span>{error}</span>
                </div>
                {error.toLowerCase().includes('already registered') && (
                  <p className="text-[11px] text-amber-200/90 pl-6">
                    Switched browsers or cleared data? Open your saved Pass Link, or ask the
                    organizer to copy your Pass Link from the Admin Dashboard.
                  </p>
                )}
              </div>
            )}

            <button type="submit" disabled={submitting} className="game-btn-primary w-full">
              {submitting ? 'Creating Player Pass...' : 'Join CHIPS QUEST'}
              <ArrowRight className="h-4 w-4" />
            </button>

            <p className="text-[11px] text-slate-400 text-center">
              No email, phone number, or password required.
            </p>
          </motion.div>
        </div>
      </form>
    </div>
  );
}
