import { useText } from '../language';
// Some upstream demos reference GLBs that are not shipped. Keep the inspector
// usable with a clearly identified still. Real project captures never use this.
export function DemoReference({ path, compact = false }: { path: string; compact?: boolean }) {
  const ui = useText();
  const file = path.split('/').pop() ?? '';
  const image = file.startsWith('guard')
    ? 'guard-views.webp'
    : file.startsWith('ball')
      ? 'ballskin_c.webp'
      : file.startsWith('court')
        ? 'court.jpg'
        : 'mech-views.webp';
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#f3f6f9]">
      <img
        src={'/assets/space-hoops/' + image}
        alt={ui('Demo preview · ') + file}
        className={compact ? 'object-contain w-full h-full p-1' : 'object-contain w-[78%] h-[70%] rounded-xl'}
        style={file.includes('-raw') ? { filter: 'grayscale(1)' } : undefined}
      />
      <span className="absolute rounded-full left-2 bottom-2 px-2 py-0.5 bg-white/95 text-[10px] font-medium text-slate-600 shadow-xs">
        {compact ? ui('2D demo') : ui('Demo reference · GLB not included')}
      </span>
    </div>
  );
}
