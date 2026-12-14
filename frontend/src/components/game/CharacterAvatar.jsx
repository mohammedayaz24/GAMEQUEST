export default function CharacterAvatar({ character, size = 'md', selected = false }) {
  const sizeClasses = {
    sm: 'h-10 w-10 text-lg rounded-xl',
    md: 'h-14 w-14 text-2xl rounded-2xl',
    lg: 'h-20 w-20 text-4xl rounded-2xl',
  }[size];

  return (
    <div
      style={{
        borderColor: selected ? character.primaryColor : `${character.primaryColor}55`,
        boxShadow: selected ? `0 0 24px ${character.primaryColor}45` : undefined,
      }}
      className={`relative flex shrink-0 items-center justify-center border bg-gradient-to-br ${character.bgGradient} ${sizeClasses} transition-transform duration-200`}
    >
      <span role="img" aria-label={character.name} className="select-none drop-shadow">
        {character.emoji}
      </span>
      <span
        style={{ backgroundColor: character.primaryColor }}
        className="absolute -bottom-1 -right-1 h-3 w-3 rounded-full border-2 border-[#0B0F17]"
      />
    </div>
  );
}
